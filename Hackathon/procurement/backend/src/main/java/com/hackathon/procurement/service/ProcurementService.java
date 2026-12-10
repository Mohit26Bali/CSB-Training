package com.hackathon.procurement.service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.procurement.dto.CategoryTotal;
import com.hackathon.procurement.dto.EventResponse;
import com.hackathon.procurement.dto.RequestDetail;
import com.hackathon.procurement.dto.SimilarRequests;
import com.hackathon.procurement.dto.ProcurementDashboard;
import com.hackathon.procurement.dto.PurchaseResponse;
import com.hackathon.procurement.dto.RequestSubmission;
import com.hackathon.procurement.dto.StatusTotal;
import com.hackathon.procurement.entity.BudgetGate;
import com.hackathon.procurement.entity.EventType;
import com.hackathon.procurement.entity.RequestEvent;
import com.hackathon.procurement.entity.ItemCategory;
import com.hackathon.procurement.entity.PurchaseRequest;
import com.hackathon.procurement.entity.RequestStatus;
import com.hackathon.procurement.entity.User;
import com.hackathon.procurement.exception.ConflictException;
import com.hackathon.procurement.exception.FieldValidationException;
import com.hackathon.procurement.exception.ForbiddenActionException;
import com.hackathon.procurement.exception.InvalidStatusException;
import com.hackathon.procurement.exception.ResourceNotFoundException;
import com.hackathon.procurement.repo.BudgetGateRepository;
import com.hackathon.procurement.repo.PurchaseRequestRepository;
import com.hackathon.procurement.repo.RequestEventRepository;
import com.hackathon.procurement.repo.UserRepository;

@Service
public class ProcurementService {

    private static final List<RequestStatus> UNFINISHED = List.of(RequestStatus.PENDING, RequestStatus.APPROVED, RequestStatus.ORDERED);

    private final PurchaseRequestRepository requests;
    private final UserRepository users;
    private final BudgetGateRepository gate;
    private final RequestEventRepository events;
    private final Clock clock;
    private final BigDecimal monthlyBudget;

    public ProcurementService(PurchaseRequestRepository requests, UserRepository users, BudgetGateRepository gate,
                              RequestEventRepository events, Clock clock, @Value("${app.budget.monthly-limit}") BigDecimal monthlyBudget) {
        this.requests = requests;
        this.users = users;
        this.gate = gate;
        this.events = events;
        this.clock = clock;
        this.monthlyBudget = monthlyBudget;
    }

    // ---------- employee ----------

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional
    public PurchaseResponse submit(String username, RequestSubmission dto) {
        User employee = findUser(username);
        ItemCategory category = parseCategory(dto.category());
        PurchaseRequest request = new PurchaseRequest(employee, dto.itemName().trim(), category, dto.quantity(),
                dto.estimatedUnitCost(), dto.justification().trim());
        if (request.getEstimatedTotal().compareTo(monthlyBudget) > 0) {
            throw new FieldValidationException("estimatedUnitCost", "The total of " + money(request.getEstimatedTotal())
                    + " is more than the whole monthly budget of " + money(monthlyBudget));
        }
        request.setSubmittedAt(now());
        requests.save(request);
        events.save(new RequestEvent(request, EventType.SUBMITTED, employee.getFullname(), null, request.getSubmittedAt()));
        return PurchaseResponse.from(request);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<PurchaseResponse> myRequests(String username, RequestStatus status, String category, String search,
                                             Integer page, Integer size) {
        return find(findUser(username).getId(), status, category, search, page, size);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    public List<PurchaseResponse> myRequests(String username, RequestStatus status, String category, String search) {
        return myRequests(username, status, category, search, null, null);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<StatusTotal> mySummary(String username) {
        return totalsByStatus(findUser(username).getId());
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public RequestDetail myRequest(Long id, String username) {
        PurchaseRequest request = requests.findById(id).filter(r -> r.getEmployee().getUsername().equals(username))
                .orElseThrow(() -> notFound(id));
        return detail(request);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public SimilarRequests similar(String username, String category) {
        List<PurchaseRequest> found = requests.findByEmployeeIdAndCategoryAndStatusInOrderBySubmittedAtDesc(
                findUser(username).getId(), parseCategory(category), UNFINISHED);
        return new SimilarRequests(found.size(), found.stream().limit(5).map(PurchaseResponse::from).collect(Collectors.toList()));
    }

    /** The requester takes back a request nobody has decided yet. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PurchaseResponse withdraw(Long id, String reason, String username) {
        PurchaseRequest request = lockOwn(id, username);
        if (request.getStatus() != RequestStatus.PENDING) {
            throw new InvalidStatusException("Only a pending request can be withdrawn; this one is " + word(request));
        }
        String why = trimmed(reason);
        request.close(RequestStatus.WITHDRAWN, why);
        log(request, EventType.WITHDRAWN, why);
        return PurchaseResponse.from(request);
    }

    /** The requester says the ordered item has arrived. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PurchaseResponse received(Long id, String username) {
        return deliver(lockOwn(id, username));
    }

    public List<Map<String, String>> categories() {
        return Arrays.stream(ItemCategory.values())
                .map(c -> Map.of("value", c.name(), "label", c.getLabel()))
                .collect(Collectors.toList());
    }

    // ---------- procurement manager ----------

    @PreAuthorize("hasRole('PROCUREMENT_MANAGER')")
    @Transactional(readOnly = true)
    public List<PurchaseResponse> allRequests(RequestStatus status, String category, String search, Integer page, Integer size) {
        return find(null, status, category, search, page, size);
    }

    @PreAuthorize("hasRole('PROCUREMENT_MANAGER')")
    public List<PurchaseResponse> allRequests(RequestStatus status, String category, String search) {
        return allRequests(status, category, search, null, null);
    }

    @PreAuthorize("hasRole('PROCUREMENT_MANAGER')")
    @Transactional(readOnly = true)
    public RequestDetail anyRequest(Long id) {
        return detail(requests.findById(id).orElseThrow(() -> notFound(id)));
    }

    /**
     * Approving checks the monthly budget, so it first locks the budget gate (always before the request row):
     * two approvals cannot both see the same remaining budget.
     */
    @PreAuthorize("hasRole('PROCUREMENT_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PurchaseResponse approve(Long id, String manager) {
        lockBudget();
        PurchaseRequest request = lockPending(id, manager);
        LocalDateTime now = now();
        requireRoom(YearMonth.from(now), request.getAmount(), request.getId(), "Approving this request");
        request.approve(manager, now);
        log(request, EventType.APPROVED, null);
        return PurchaseResponse.from(request);
    }

    @PreAuthorize("hasRole('PROCUREMENT_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PurchaseResponse reject(Long id, String reason, String manager) {
        if (reason == null || reason.isBlank()) {
            throw new FieldValidationException("reason", "A reason is required when rejecting a request");
        }
        PurchaseRequest request = lockPending(id, manager);
        request.reject(manager, reason.trim(), now());
        log(request, EventType.REJECTED, reason.trim());
        return PurchaseResponse.from(request);
    }

    /**
     * Records the order. A price above the current amount has to fit in the budget of the month the request was approved in, so this
     * takes the budget gate as well.
     */
    @PreAuthorize("hasRole('PROCUREMENT_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PurchaseResponse markOrdered(Long id, String orderReference, BigDecimal actualTotal) {
        lockBudget();
        PurchaseRequest request = lock(id);
        if (request.getStatus() != RequestStatus.APPROVED) {
            throw new InvalidStatusException("Only approved requests can be ordered; this one is " + word(request));
        }
        if (actualTotal != null && actualTotal.compareTo(request.getEstimatedTotal()) > 0) {
            requireRoom(YearMonth.from(request.getDecidedAt()), actualTotal, request.getId(), "This price");
        }
        String reference = trimmed(orderReference);
        request.markOrdered(reference, actualTotal, now());
        String note = (reference == null ? "" : "Order " + reference) + (reference != null && actualTotal != null ? ", " : "")
                + (actualTotal == null ? "" : "price paid " + money(actualTotal) + " (estimate " + money(request.getEstimatedTotal()) + ")");
        log(request, EventType.ORDERED, note.isEmpty() ? null : note);
        return PurchaseResponse.from(request);
    }

    @PreAuthorize("hasRole('PROCUREMENT_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PurchaseResponse markOrdered(Long id, String orderReference) {
        return markOrdered(id, orderReference, null);
    }

    @PreAuthorize("hasRole('PROCUREMENT_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PurchaseResponse markDelivered(Long id) {
        return deliver(lock(id));
    }

    /** An approved or ordered request that will not happen. Its money goes back to the budget. */
    @PreAuthorize("hasRole('PROCUREMENT_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PurchaseResponse cancel(Long id, String reason) {
        if (reason == null || reason.isBlank()) {
            throw new FieldValidationException("reason", "A reason is required when cancelling a request");
        }
        PurchaseRequest request = lock(id);
        if (request.getStatus() != RequestStatus.APPROVED && request.getStatus() != RequestStatus.ORDERED) {
            throw new InvalidStatusException("Only an approved or ordered request can be cancelled; this one is " + word(request));
        }
        request.close(RequestStatus.CANCELLED, reason.trim());
        log(request, EventType.CANCELLED, reason.trim());
        return PurchaseResponse.from(request);
    }

    @PreAuthorize("hasRole('PROCUREMENT_MANAGER')")
    @Transactional(readOnly = true)
    public ProcurementDashboard dashboard() {
        YearMonth month = YearMonth.from(now());
        List<CategoryTotal> byCategory = requests.committedByCategory(start(month), start(month.plusMonths(1))).stream()
                .map(row -> {
                    ItemCategory c = (ItemCategory) row[0];
                    return new CategoryTotal(c.name(), c.getLabel(), ((Number) row[1]).intValue(), decimal(row[2]));
                })
                .sorted(Comparator.comparing(CategoryTotal::amount).reversed())
                .collect(Collectors.toList());
        BigDecimal spent = byCategory.stream().map(CategoryTotal::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new ProcurementDashboard(totalsByStatus((Long) null), monthlyBudget, spent,
                monthlyBudget.subtract(spent).max(BigDecimal.ZERO), byCategory, requests.oldestPending().orElse(null));
    }

    // ---------- helpers ----------

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    private static LocalDateTime start(YearMonth month) {
        return month.atDay(1).atStartOfDay();
    }

    private void lockBudget() {
        gate.lock().orElseGet(() -> gate.saveAndFlush(BudgetGate.create()));
    }

    /** Refuses an amount that would take the month's committed spend over the budget. Call only while holding the budget gate. */
    private void requireRoom(YearMonth month, BigDecimal amount, Long except, String what) {
        BigDecimal committed = decimal(requests.committedTotal(start(month), start(month.plusMonths(1)), except));
        if (committed.add(amount).compareTo(monthlyBudget) > 0) {
            BigDecimal remaining = monthlyBudget.subtract(committed).max(BigDecimal.ZERO);
            throw new ConflictException(what + " (" + money(amount) + ") would exceed that month's budget of "
                    + money(monthlyBudget) + ". Remaining: " + money(remaining));
        }
    }

    private static BigDecimal decimal(Object value) {
        if (value == null) {
            return BigDecimal.ZERO;
        }
        return value instanceof BigDecimal d ? d : new BigDecimal(value.toString());
    }

    private PurchaseResponse deliver(PurchaseRequest request) {
        if (request.getStatus() != RequestStatus.ORDERED) {
            throw new InvalidStatusException("Only ordered requests can be marked delivered; this one is " + word(request));
        }
        request.markDelivered(now());
        log(request, EventType.DELIVERED, null);
        return PurchaseResponse.from(request);
    }

    private void log(PurchaseRequest request, EventType type, String note) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        events.save(new RequestEvent(request, type, findUser(username).getFullname(), note, now()));
    }

    private RequestDetail detail(PurchaseRequest request) {
        return new RequestDetail(PurchaseResponse.from(request),
                events.findByRequestIdOrderByAtAscIdAsc(request.getId()).stream().map(EventResponse::from).collect(Collectors.toList()));
    }

    private ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Purchase request not found with id " + id);
    }

    private PurchaseRequest lock(Long id) {
        return requests.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
    }

    /** Someone else's request is reported as missing, so ids reveal nothing. */
    private PurchaseRequest lockOwn(Long id, String username) {
        PurchaseRequest request = lock(id);
        if (!request.getEmployee().getUsername().equals(username)) {
            throw notFound(id);
        }
        return request;
    }

    private PurchaseRequest lockPending(Long id, String manager) {
        PurchaseRequest request = lock(id);
        if (request.getEmployee().getUsername().equals(manager)) {
            throw new ForbiddenActionException("You cannot approve or reject your own request");
        }
        if (request.getStatus() != RequestStatus.PENDING) {
            throw new InvalidStatusException("This request is already " + word(request) + " and cannot be decided again");
        }
        return request;
    }

    private static String word(PurchaseRequest request) {
        return request.getStatus().name().toLowerCase(Locale.ROOT);
    }

    private static String trimmed(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    private List<PurchaseResponse> find(Long employeeId, RequestStatus status, String category, String search, Integer page, Integer size) {
        ItemCategory wanted = (category == null || category.isBlank()) ? null : parseCategory(category);
        return requests.search(employeeId, status, wanted, Paging.like(search), numberId(search), Paging.of(page, size)).stream()
                .map(PurchaseResponse::from).collect(Collectors.toList());
    }

    /** "PR-1042" finds the request with that number; anything else matches no id. */
    private static Long numberId(String search) {
        if (search == null || !search.trim().matches("(?i)PR-\\d{1,12}")) {
            return -1L;
        }
        return Long.parseLong(search.trim().substring(3)) - 1000;
    }

    private List<StatusTotal> totalsByStatus(Long employeeId) {
        Map<RequestStatus, Object[]> by = requests.totalsByStatus(employeeId).stream()
                .collect(Collectors.toMap(row -> (RequestStatus) row[0], row -> row));
        return Arrays.stream(RequestStatus.values())
                .map(s -> {
                    Object[] row = by.get(s);
                    return new StatusTotal(s.name(), row == null ? 0 : ((Number) row[1]).intValue(), row == null ? BigDecimal.ZERO : decimal(row[2]));
                })
                .collect(Collectors.toList());
    }

    private String money(BigDecimal amount) {
        return "₹" + String.format(Locale.US, "%,.2f", amount);
    }

    private User findUser(String username) {
        return users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private ItemCategory parseCategory(String value) {
        try {
            return ItemCategory.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new FieldValidationException("category", "Unknown category '" + value + "'");
        }
    }
}
