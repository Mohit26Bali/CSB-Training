package com.hackathon.warranty.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.warranty.dto.ClaimActions;
import com.hackathon.warranty.dto.ClaimDetail;
import com.hackathon.warranty.dto.ClaimRequest;
import com.hackathon.warranty.dto.EventResponse;
import com.hackathon.warranty.dto.ClaimResponse;
import com.hackathon.warranty.dto.StatusCount;
import com.hackathon.warranty.entity.Claim;
import com.hackathon.warranty.entity.ClaimEvent;
import com.hackathon.warranty.entity.EventType;
import com.hackathon.warranty.entity.RepairOutcome;
import com.hackathon.warranty.entity.ClaimPriority;
import com.hackathon.warranty.entity.ClaimStatus;
import com.hackathon.warranty.entity.Product;
import com.hackathon.warranty.entity.User;
import com.hackathon.warranty.exception.BusinessRuleException;
import com.hackathon.warranty.exception.ConflictException;
import com.hackathon.warranty.exception.FieldValidationException;
import com.hackathon.warranty.exception.InvalidStatusException;
import com.hackathon.warranty.exception.ResourceNotFoundException;
import com.hackathon.warranty.repo.ClaimEventRepository;
import com.hackathon.warranty.repo.ClaimRepository;
import com.hackathon.warranty.repo.ProductRepository;
import com.hackathon.warranty.repo.UserRepository;

@Service
public class ClaimService {

    private static final EnumSet<ClaimStatus> ACTIVE = EnumSet.of(ClaimStatus.PENDING, ClaimStatus.NEEDS_INFO, ClaimStatus.APPROVED,
            ClaimStatus.IN_REPAIR);
    private static final EnumSet<ClaimStatus> UNDECIDED = EnumSet.of(ClaimStatus.PENDING, ClaimStatus.NEEDS_INFO);

    private final ClaimRepository claims;
    private final ProductRepository products;
    private final UserRepository users;
    private final ClaimEventRepository events;
    private final Clock clock;

    public ClaimService(ClaimRepository claims, ProductRepository products, UserRepository users, ClaimEventRepository events, Clock clock) {
        this.claims = claims;
        this.products = products;
        this.users = users;
        this.events = events;
        this.clock = clock;
    }

    // ---------- customer ----------

    /**
     * The product row is locked first, so two claims for the same product at the same moment are handled one after
     * the other and the second one sees the first as an open claim.
     */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse file(String username, ClaimRequest request) {
        User customer = findUser(username);
        ClaimPriority priority = parsePriority(request.priority());
        Product product = products.findByIdForUpdate(request.productId())
                .orElseThrow(() -> new ResourceNotFoundException("Product not found with id " + request.productId()));
        if (!product.getOwner().getUsername().equals(username)) {
            throw new ResourceNotFoundException("Product not found with id " + request.productId()); // never reveal others' products
        }
        LocalDate today = today();
        if (!product.isWarrantyActive(today)) {
            throw new BusinessRuleException("The warranty for " + product.getName() + " expired on " + product.getWarrantyEnd()
                    + ", so a claim cannot be filed");
        }
        if (claims.existsByProductAndStatusIn(product, ACTIVE)) {
            throw new ConflictException("There is already an open claim for " + product.getName()
                    + ". Wait until it is completed or rejected before filing another");
        }
        Claim claim = new Claim(product, customer, request.issueDescription().trim(), priority);
        claim.setCreatedAt(now());
        claims.save(claim);
        log(claim, EventType.FILED, null);
        return mineView(claim);
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(readOnly = true)
    public List<ClaimResponse> myClaims(String username, ClaimStatus status, String search, Integer page, Integer size) {
        return claims.search(findUser(username).getId(), status, null, Paging.like(search), numberId(search), Paging.of(page, size))
                .stream().map(this::mineView).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    public List<ClaimResponse> myClaims(String username, ClaimStatus status) {
        return myClaims(username, status, null, null, null);
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(readOnly = true)
    public List<StatusCount> mySummary(String username) {
        return counts(findUser(username).getId());
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(readOnly = true)
    public ClaimDetail myClaim(Long id, String username) {
        Claim claim = claims.findById(id).filter(c -> c.getCustomer().getUsername().equals(username)).orElseThrow(() -> notFound(id));
        return new ClaimDetail(mineView(claim), history(claim), List.of());
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse withdraw(Long id, String reason, String username) {
        Claim claim = lockOwn(id, username);
        if (!UNDECIDED.contains(claim.getStatus())) {
            throw new InvalidStatusException("Only a claim that is not yet decided can be withdrawn; this one is " + word(claim.getStatus()));
        }
        claim.moveTo(ClaimStatus.WITHDRAWN);
        log(claim, EventType.WITHDRAWN, blankToNull(reason));
        return mineView(claim);
    }

    /** A message from the customer. If the agent was waiting for it, the claim goes back into the queue. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse customerMessage(Long id, String text, String username) {
        String message = required(text, "text", "Write a message first");
        Claim claim = lockOwn(id, username);
        requireOpen(claim);
        if (claim.getStatus() == ClaimStatus.NEEDS_INFO) {
            claim.moveTo(ClaimStatus.PENDING);
        }
        log(claim, EventType.MESSAGE, message);
        return mineView(claim);
    }

    // ---------- service agent ----------

    /** Newest first; the pending queue is ordered by priority (high first), then by who has waited longest. */
    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(readOnly = true)
    public List<ClaimResponse> list(ClaimStatus status, String priority, String search, Integer page, Integer size) {
        ClaimPriority wanted = (priority == null || priority.isBlank()) ? null : parsePriority(priority);
        List<Claim> found = status == ClaimStatus.PENDING
                ? claims.queue(null, status, wanted, Paging.like(search), numberId(search), Paging.of(page, size))
                : claims.search(null, status, wanted, Paging.like(search), numberId(search), Paging.of(page, size));
        return found.stream().map(this::agentView).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    public List<ClaimResponse> list(ClaimStatus status, String priority, String search) {
        return list(status, priority, search, null, null);
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(readOnly = true)
    public List<StatusCount> summary() {
        return counts(null);
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(readOnly = true)
    public ClaimDetail anyClaim(Long id) {
        Claim claim = claims.findById(id).orElseThrow(() -> notFound(id));
        return new ClaimDetail(agentView(claim), history(claim),
                claims.findByProductAndIdNotOrderByCreatedAtDesc(claim.getProduct(), claim.getId()).stream()
                        .map(this::agentView).collect(Collectors.toList()));
    }

    /** Approval needs the proof of purchase: without it the warranty is only the customer's word. */
    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse approve(Long id, String agent) {
        Claim claim = lock(id, ClaimStatus.PENDING, "approved");
        if (claim.getProduct().getReceiptFileName() == null) {
            throw new ConflictException("There is no proof of purchase yet. Ask the customer to upload it before approving");
        }
        claim.approve(agent, now());
        log(claim, EventType.APPROVED, null);
        return agentView(claim);
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse reject(Long id, String agent, String reason) {
        String why = required(reason, "reason", "A reason is required when rejecting a claim");
        Claim claim = lock(id);
        if (!UNDECIDED.contains(claim.getStatus())) {
            throw new InvalidStatusException("Only pending claims can be rejected; this one is " + word(claim.getStatus()));
        }
        claim.reject(agent, why, now());
        log(claim, EventType.REJECTED, why);
        return agentView(claim);
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse requestInfo(Long id, String question) {
        String text = required(question, "text", "Say what you need from the customer");
        Claim claim = lock(id, ClaimStatus.PENDING, "asked about");
        claim.moveTo(ClaimStatus.NEEDS_INFO);
        log(claim, EventType.INFO_REQUESTED, text);
        return agentView(claim);
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse agentMessage(Long id, String text) {
        String message = required(text, "text", "Write a message first");
        Claim claim = lock(id);
        requireOpen(claim);
        log(claim, EventType.MESSAGE, message);
        return agentView(claim);
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse changePriority(Long id, String priority) {
        ClaimPriority next = parsePriority(required(priority, "priority", "Choose a priority"));
        Claim claim = lock(id);
        requireOpen(claim);
        if (claim.getPriority() != next) {
            String note = claim.getPriority().name().toLowerCase(Locale.ROOT) + " → " + next.name().toLowerCase(Locale.ROOT);
            claim.changePriority(next);
            log(claim, EventType.PRIORITY_CHANGED, note);
        }
        return agentView(claim);
    }

    /** Sets the purchase date and length to what the proof of purchase shows, with a note saying why. */
    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse correctWarranty(Long id, ClaimActions.Warranty change) {
        String note = required(change.note(), "note", "Say why the dates are being changed");
        if (change.purchaseDate().isAfter(today())) {
            throw new FieldValidationException("purchaseDate", "Purchase date cannot be in the future");
        }
        Claim claim = lock(id);
        if (!UNDECIDED.contains(claim.getStatus())) {
            throw new InvalidStatusException("The warranty can only be corrected before a claim is decided; this one is " + word(claim.getStatus()));
        }
        Product product = claim.getProduct();
        String before = product.getPurchaseDate() + ", " + product.getWarrantyMonths() + " months";
        product.correctWarranty(change.purchaseDate(), change.warrantyMonths());
        log(claim, EventType.WARRANTY_CORRECTED,
                before + " → " + change.purchaseDate() + ", " + change.warrantyMonths() + " months. " + note);
        return agentView(claim);
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse startRepair(Long id) {
        Claim claim = lock(id, ClaimStatus.APPROVED, "moved to repair");
        claim.startRepair(now());
        log(claim, EventType.REPAIR_STARTED, null);
        return agentView(claim);
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ClaimResponse complete(Long id, String outcome, String note) {
        // the stage first, so "not in repair" is not hidden behind a form error
        Claim claim = lock(id, ClaimStatus.IN_REPAIR, "completed");
        RepairOutcome result = parseOutcome(outcome);
        String done = required(note, "resolutionNote", "Say what was done");
        claim.complete(result, done, now());
        log(claim, EventType.COMPLETED, result.name().toLowerCase(Locale.ROOT).replace('_', ' ') + ": " + done);
        return agentView(claim);
    }

    // ---------- helpers ----------

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    private LocalDate today() {
        return LocalDate.now(clock);
    }

    private void log(Claim claim, EventType type, String message) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        User actor = findUser(username);
        events.save(new ClaimEvent(claim, type, actor.getFullname(), actor.getRole() == com.hackathon.warranty.entity.Role.SERVICE_AGENT,
                message, now()));
    }

    private List<EventResponse> history(Claim claim) {
        return events.findByClaimIdOrderByAtAscIdAsc(claim.getId()).stream().map(EventResponse::from).collect(Collectors.toList());
    }

    private String nameOf(String username) {
        return username == null ? null : users.findByUsername(username).map(User::getFullname).orElse(null);
    }

    private ClaimResponse agentView(Claim claim) {
        return ClaimResponse.from(claim, claim.getDecidedBy(), nameOf(claim.getDecidedBy()));
    }

    /** Customers see the agent's name, not their sign-in name. */
    private ClaimResponse mineView(Claim claim) {
        return ClaimResponse.from(claim, null, nameOf(claim.getDecidedBy()));
    }

    private List<StatusCount> counts(Long customerId) {
        Map<ClaimStatus, Long> by = claims.countByStatus(customerId).stream()
                .collect(Collectors.toMap(row -> (ClaimStatus) row[0], row -> ((Number) row[1]).longValue()));
        return Arrays.stream(ClaimStatus.values()).map(s -> new StatusCount(s.name(), by.getOrDefault(s, 0L))).collect(Collectors.toList());
    }

    /** "WC-1042" finds the claim with that number; anything else matches no id. */
    private static Long numberId(String search) {
        if (search == null || !search.trim().matches("(?i)WC-\\d{1,12}")) {
            return -1L;
        }
        return Long.parseLong(search.trim().substring(3)) - 1000;
    }

    private ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Claim not found with id " + id);
    }

    private Claim lock(Long id) {
        return claims.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
    }

    /** Loads the claim under a row lock and checks it is in the status the action needs. */
    private Claim lock(Long id, ClaimStatus required, String action) {
        Claim claim = lock(id);
        if (claim.getStatus() != required) {
            throw new InvalidStatusException("Only " + word(required) + " claims can be " + action + "; this one is " + word(claim.getStatus()));
        }
        return claim;
    }

    /** Someone else's claim is reported as missing, so ids reveal nothing. */
    private Claim lockOwn(Long id, String username) {
        Claim claim = lock(id);
        if (!claim.getCustomer().getUsername().equals(username)) {
            throw notFound(id);
        }
        return claim;
    }

    private static void requireOpen(Claim claim) {
        if (!ACTIVE.contains(claim.getStatus())) {
            throw new InvalidStatusException("This claim is " + word(claim.getStatus()) + " and takes no more changes");
        }
    }

    private static String word(ClaimStatus status) {
        return status.name().toLowerCase(Locale.ROOT).replace('_', ' ');
    }

    private static String required(String value, String field, String message) {
        if (value == null || value.isBlank()) {
            throw new FieldValidationException(field, message);
        }
        return value.trim();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private User findUser(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private ClaimPriority parsePriority(String value) {
        if (value == null || value.isBlank()) {
            return ClaimPriority.MEDIUM;
        }
        try {
            return ClaimPriority.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new FieldValidationException("priority", "Priority must be LOW, MEDIUM or HIGH");
        }
    }

    private static RepairOutcome parseOutcome(String value) {
        try {
            return RepairOutcome.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException | NullPointerException ex) {
            throw new FieldValidationException("outcome", "Say whether it was repaired, replaced or had no fault");
        }
    }
}
