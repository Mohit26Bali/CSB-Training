package com.hackathon.complaints.service;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.complaints.config.Targets;
import com.hackathon.complaints.dto.AgentResponse;
import com.hackathon.complaints.dto.ComplaintDetail;
import com.hackathon.complaints.dto.ComplaintRequest;
import com.hackathon.complaints.dto.ComplaintResponse;
import com.hackathon.complaints.dto.Count;
import com.hackathon.complaints.dto.DayCount;
import com.hackathon.complaints.dto.EventResponse;
import com.hackathon.complaints.dto.QueueCounts;
import com.hackathon.complaints.dto.SimilarResponse;
import com.hackathon.complaints.dto.Statistics;
import com.hackathon.complaints.entity.Category;
import com.hackathon.complaints.entity.Complaint;
import com.hackathon.complaints.entity.ComplaintEvent;
import com.hackathon.complaints.entity.ComplaintStatus;
import com.hackathon.complaints.entity.EventType;
import com.hackathon.complaints.entity.Priority;
import com.hackathon.complaints.entity.Role;
import com.hackathon.complaints.entity.User;
import com.hackathon.complaints.exception.BusinessRuleException;
import com.hackathon.complaints.exception.ConflictException;
import com.hackathon.complaints.exception.FieldValidationException;
import com.hackathon.complaints.exception.ForbiddenActionException;
import com.hackathon.complaints.exception.InvalidStatusException;
import com.hackathon.complaints.exception.ResourceNotFoundException;
import com.hackathon.complaints.repo.ComplaintEventRepository;
import com.hackathon.complaints.repo.ComplaintRepository;
import com.hackathon.complaints.repo.UserRepository;

/**
 * Complaints, the conversation about them, the agents' queue, the status flow, targets, customer feedback and statistics. Every change to a
 * complaint takes its row lock first (under READ_COMMITTED), so two agents, or an agent and the customer, cannot change the same one at once.
 */
@Service
public class ComplaintService {

    private static final EnumSet<ComplaintStatus> ACTIVE = EnumSet.of(ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS,
            ComplaintStatus.WAITING_ON_CUSTOMER);
    private static final EnumSet<ComplaintStatus> ALL = EnumSet.allOf(ComplaintStatus.class);
    private static final Pattern REFERENCE = Pattern.compile("(?i)\\s*(?:cmp-)?(\\d{1,12})\\s*");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    private final ComplaintRepository complaints;
    private final ComplaintEventRepository events;
    private final UserRepository users;
    private final Targets targets;
    private final Clock clock;

    public ComplaintService(ComplaintRepository complaints, ComplaintEventRepository events, UserRepository users, Targets targets, Clock clock) {
        this.complaints = complaints;
        this.events = events;
        this.users = users;
        this.targets = targets;
        this.clock = clock;
    }

    // ---------- customer ----------

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional
    public ComplaintResponse file(String username, ComplaintRequest request) {
        User customer = findUser(username);
        Category category = parse(Category.class, request.category(), "category");
        Priority priority = parse(Priority.class, request.priority(), "priority");
        LocalDateTime now = now();
        Complaint complaint = new Complaint(request.subject().trim(), request.description().trim(), category, priority, customer, now);
        complaint.setTargets(targets.responseDue(priority, now), targets.resolutionDue(priority, now));
        Complaint saved = complaints.save(complaint);
        log(saved, customer, EventType.FILED, ComplaintStatus.OPEN, null);
        return view(saved);
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(readOnly = true)
    public List<ComplaintResponse> mine(String username, ComplaintStatus status, String search) {
        return mineList(username, status, search, null, null);
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(readOnly = true)
    public List<ComplaintResponse> mine(String username, ComplaintStatus status, String search, Integer page, Integer size) {
        return mineList(username, status, search, page, size);
    }

    private List<ComplaintResponse> mineList(String username, ComplaintStatus status, String search, Integer page, Integer size) {
        findUser(username);
        return views(complaints.mineIds(username, status == null ? ALL : EnumSet.of(status), Paging.like(search), numberIn(search),
                Paging.of(page, size)));
    }

    /** The customer's own unfinished complaints in this category, shown before they file another one. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(readOnly = true)
    public SimilarResponse similar(String username, String category) {
        List<Long> ids = complaints.similarIds(username, parse(Category.class, category, "category"), ACTIVE);
        return new SimilarResponse(ids.size(), views(ids.stream().limit(3).toList()));
    }

    /** A complaint with its timeline. Customers can only open their own, and never see internal notes. */
    @Transactional(readOnly = true)
    public ComplaintDetail detail(Long id, String username, boolean agent) {
        Complaint complaint = complaints.findWithPeopleById(id).orElseThrow(() -> notFound(id));
        if (!agent && !complaint.getCustomer().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only view your own complaints");
        }
        List<EventResponse> timeline = events.findByComplaintOrderByCreatedAtAscIdAsc(complaint).stream()
                .filter(e -> agent || e.getType() != EventType.NOTE)
                .map(EventResponse::from).collect(Collectors.toList());
        return new ComplaintDetail(view(complaint), timeline);
    }

    /** A message from the customer. If the desk was waiting for them, work resumes. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComplaintResponse reply(Long id, String username, String text) {
        Complaint complaint = lockOwn(id, username);
        if (!complaint.getStatus().isActive()) {
            throw new InvalidStatusException("This complaint is " + label(complaint.getStatus()) + ", so you can no longer add to it");
        }
        User customer = findUser(username);
        log(complaint, customer, EventType.REPLY, null, text.trim());
        if (complaint.getStatus() == ComplaintStatus.WAITING_ON_CUSTOMER) {
            complaint.moveTo(ComplaintStatus.IN_PROGRESS, null, now());
            log(complaint, customer, EventType.STATUS_CHANGED, ComplaintStatus.IN_PROGRESS, "The customer replied");
        } else {
            complaint.touch(now());
        }
        return view(complaint);
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComplaintResponse withdraw(Long id, String username, String reason) {
        Complaint complaint = lockOwn(id, username);
        if (complaint.getStatus() != ComplaintStatus.OPEN) {
            throw new InvalidStatusException("Only a complaint nobody has started on can be withdrawn. Add a message instead.");
        }
        complaint.moveTo(ComplaintStatus.WITHDRAWN, null, now());
        log(complaint, findUser(username), EventType.STATUS_CHANGED, ComplaintStatus.WITHDRAWN, clean(reason));
        return view(complaint);
    }

    /** "Yes, this is sorted": closes it. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComplaintResponse confirm(Long id, String username) {
        Complaint complaint = lockOwn(id, username);
        requireResolved(complaint);
        complaint.moveTo(ComplaintStatus.CLOSED, null, now());
        log(complaint, findUser(username), EventType.STATUS_CHANGED, ComplaintStatus.CLOSED, "Confirmed by the customer");
        return view(complaint);
    }

    /** "No, it is not fixed": back to work, within the window. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComplaintResponse reopen(Long id, String username, String reason) {
        Complaint complaint = lockOwn(id, username);
        requireResolved(complaint);
        String text = clean(reason);
        if (text == null) {
            throw new FieldValidationException("reason", "Say what is still wrong");
        }
        LocalDateTime now = now();
        if (!now.isBefore(complaint.getResolvedAt().plusDays(targets.reopenDays()))) {
            throw new BusinessRuleException("The " + targets.reopenDays() + " days to reopen have passed. Please file a new complaint.");
        }
        complaint.reopen(targets.resolutionDue(complaint.getPriority(), now), now);
        log(complaint, findUser(username), EventType.STATUS_CHANGED, ComplaintStatus.IN_PROGRESS, text);
        return view(complaint);
    }

    /** The customer rates how it was handled, once, after it is resolved. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComplaintResponse feedback(Long id, String username, int rating, String comment) {
        Complaint complaint = complaints.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!complaint.getCustomer().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only rate your own complaints");
        }
        if (!complaint.getStatus().isFinished()) {
            throw new InvalidStatusException("You can rate a complaint once it has been resolved");
        }
        if (complaint.getRating() != null) {
            throw new ConflictException("You have already rated this complaint");
        }
        String text = clean(comment);
        complaint.rate(rating, text, now());
        log(complaint, findUser(username), EventType.FEEDBACK, null, rating + " of 5" + (text == null ? "" : ": " + text));
        return view(complaint);
    }

    public Map<String, Object> meta() {
        return Map.of("categories", Arrays.stream(Category.values()).map(Enum::name).toList(),
                "priorities", Arrays.stream(Priority.values()).map(Enum::name).toList());
    }

    // ---------- agent ----------

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(readOnly = true)
    public List<ComplaintResponse> queue(String agentUsername, ComplaintStatus status, Priority priority, Category category,
                                         String assignee, String search) {
        return queueList(agentUsername, status, false, priority, category, assignee, false, search, null, null);
    }

    /** The queue: unfinished complaints first, most urgent on top and longest waiting first within a priority. */
    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(readOnly = true)
    public List<ComplaintResponse> queue(String agentUsername, ComplaintStatus status, boolean activeOnly, Priority priority, Category category,
                                         String assignee, boolean overdue, String search, Integer page, Integer size) {
        return queueList(agentUsername, status, activeOnly, priority, category, assignee, overdue, search, page, size);
    }

    private List<ComplaintResponse> queueList(String me, ComplaintStatus status, boolean activeOnly, Priority priority, Category category,
                                              String assignee, boolean overdue, String search, Integer page, Integer size) {
        boolean unassigned = "unassigned".equalsIgnoreCase(assignee);
        String owner = unassigned || assignee == null || assignee.isBlank() ? null : "me".equalsIgnoreCase(assignee) ? me : assignee;
        EnumSet<ComplaintStatus> statuses = status != null ? EnumSet.of(status) : activeOnly ? ACTIVE : ALL;
        return views(complaints.queueIds(statuses, ACTIVE, priority, category, unassigned, owner, overdue, now(), Paging.like(search),
                numberIn(search), Paging.of(page, size)));
    }

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(readOnly = true)
    public QueueCounts counts(String agentUsername) {
        Map<String, Long> byStatus = countsBy(complaints.countsByStatus());
        long total = byStatus.values().stream().mapToLong(Long::longValue).sum();
        long active = ACTIVE.stream().mapToLong(s -> byStatus.getOrDefault(s.name(), 0L)).sum();
        return new QueueCounts(byStatus, total, active, complaints.countOverdue(now()),
                loads().getOrDefault(agentUsername, 0L), complaints.countUnassigned(ACTIVE));
    }

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComplaintResponse assign(Long id, String assigneeUsername, String actorUsername) {
        Complaint complaint = complaints.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!complaint.getStatus().isActive()) {
            throw new InvalidStatusException("A " + label(complaint.getStatus()) + " complaint cannot be reassigned");
        }
        User actor = findUser(actorUsername);
        if (assigneeUsername == null || assigneeUsername.isBlank()) {
            if (complaint.getStatus() != ComplaintStatus.OPEN) {
                throw new BusinessRuleException("Work has started on this complaint, so it needs an owner. Reassign it instead.");
            }
            complaint.assignTo(null, now());
            log(complaint, actor, EventType.ASSIGNED, null, "Put back in the unassigned queue");
        } else {
            User agent = users.findByUsername(assigneeUsername.trim()).filter(u -> u.getRole() == Role.SUPPORT_AGENT)
                    .orElseThrow(() -> new FieldValidationException("assignee", "'" + assigneeUsername + "' is not a support agent"));
            complaint.assignTo(agent, now());
            log(complaint, actor, EventType.ASSIGNED, null, "Assigned to " + agent.getFullname());
        }
        return view(complaint);
    }

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComplaintResponse updateStatus(Long id, String target, String note, String actorUsername) {
        return move(id, target, note, false, actorUsername);
    }

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComplaintResponse updateStatus(Long id, String target, String note, boolean confirmNotMine, String actorUsername) {
        return move(id, target, note, confirmNotMine, actorUsername);
    }

    /**
     * Resolving needs resolution notes; waiting needs the question; closing before the customer's window is over needs a reason; resolving a
     * colleague's complaint needs a confirmation. Starting work takes the complaint for the agent if nobody owns it.
     */
    private ComplaintResponse move(Long id, String target, String note, boolean confirmNotMine, String actorUsername) {
        Complaint complaint = complaints.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        ComplaintStatus next = parse(ComplaintStatus.class, target, "status");
        ComplaintStatus current = complaint.getStatus();
        if (current == ComplaintStatus.CLOSED) {
            throw new InvalidStatusException("This complaint is closed and cannot be reopened");
        }
        if (current == ComplaintStatus.WITHDRAWN) {
            throw new InvalidStatusException("The customer withdrew this complaint");
        }
        if (!current.next().contains(next)) {
            String allowed = current.next().stream().map(ComplaintService::label).collect(Collectors.joining(" or "));
            throw new InvalidStatusException("A complaint that is " + label(current) + " can only move to " + allowed + ", not " + label(next));
        }
        String text = clean(note);
        LocalDateTime now = now();
        if (next == ComplaintStatus.RESOLVED && text == null) {
            throw new FieldValidationException("note", "Resolution notes are required when resolving a complaint");
        }
        if (next == ComplaintStatus.WAITING_ON_CUSTOMER && text == null) {
            throw new FieldValidationException("note", "Tell the customer what you need from them");
        }
        if (next == ComplaintStatus.CLOSED && text == null) {
            LocalDateTime until = complaint.getResolvedAt().plusDays(targets.reopenDays());
            if (now.isBefore(until)) {
                throw new FieldValidationException("note", "The customer has until " + DAY.format(until) + " to reply. Give a reason to close it now.");
            }
        }
        User actor = findUser(actorUsername);
        if (next == ComplaintStatus.RESOLVED && !confirmNotMine && complaint.getAssignee() != null
                && !complaint.getAssignee().getId().equals(actor.getId())) {
            throw new ConflictException("This complaint is assigned to " + complaint.getAssignee().getFullname() + ". Confirm to resolve it anyway.");
        }
        if (next == ComplaintStatus.IN_PROGRESS && complaint.getAssignee() == null) {
            complaint.assignTo(actor, now);
        }
        if (current == ComplaintStatus.RESOLVED && next == ComplaintStatus.IN_PROGRESS) {
            complaint.reopen(targets.resolutionDue(complaint.getPriority(), now), now);
        } else {
            complaint.moveTo(next, text, now);
        }
        complaint.responded(now);
        log(complaint, actor, EventType.STATUS_CHANGED, next, text);
        return view(complaint);
    }

    /** A reply the customer sees, or a private note. */
    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComplaintResponse message(Long id, String text, boolean internal, String actorUsername) {
        Complaint complaint = complaints.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!internal) {
            if (complaint.getStatus() == ComplaintStatus.CLOSED || complaint.getStatus() == ComplaintStatus.WITHDRAWN) {
                throw new InvalidStatusException("A " + label(complaint.getStatus()) + " complaint cannot be replied to. Add an internal note instead.");
            }
            complaint.responded(now());
        }
        complaint.touch(now());
        log(complaint, findUser(actorUsername), internal ? EventType.NOTE : EventType.REPLY, null, text.trim());
        return view(complaint);
    }

    /** Corrects the category or priority; the targets move with the priority. */
    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComplaintResponse triage(Long id, String category, String priority, String actorUsername) {
        Complaint complaint = complaints.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!complaint.getStatus().isActive()) {
            throw new InvalidStatusException("A " + label(complaint.getStatus()) + " complaint can no longer be changed");
        }
        Category newCategory = category == null || category.isBlank() ? complaint.getCategory() : parse(Category.class, category, "category");
        Priority newPriority = priority == null || priority.isBlank() ? complaint.getPriority() : parse(Priority.class, priority, "priority");
        List<String> changes = new ArrayList<>();
        if (newCategory != complaint.getCategory()) {
            changes.add("category " + word(complaint.getCategory()) + " → " + word(newCategory));
        }
        if (newPriority != complaint.getPriority()) {
            changes.add("priority " + word(complaint.getPriority()) + " → " + word(newPriority));
            if (complaint.getResponseDueAt() != null && complaint.getResolutionDueAt() != null) {
                // shift by the difference, so time already spent waiting for the customer is kept
                complaint.setTargets(
                        complaint.getResponseDueAt().plusHours(targets.hours("response", newPriority) - targets.hours("response", complaint.getPriority())),
                        complaint.getResolutionDueAt().plusHours(targets.hours("resolution", newPriority) - targets.hours("resolution", complaint.getPriority())));
            }
        }
        if (!changes.isEmpty()) {
            complaint.triage(newCategory, newPriority, now());
            log(complaint, findUser(actorUsername), EventType.TRIAGED, null, String.join("; ", changes));
        }
        return view(complaint);
    }

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(readOnly = true)
    public List<AgentResponse> agents() {
        Map<String, Long> active = loads();
        return users.findByRoleOrderByFullnameAsc(Role.SUPPORT_AGENT).stream()
                .map(u -> new AgentResponse(u.getUsername(), u.getFullname(), active.getOrDefault(u.getUsername(), 0L))).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(readOnly = true)
    public Statistics statistics(String agentUsername) {
        LocalDateTime now = now();
        Map<String, Long> byStatus = countsBy(complaints.countsByStatus());
        Map<String, Long> byCategory = countsBy(complaints.countsByCategory());
        Map<String, Long> byPriority = countsBy(complaints.countsByPriority(ACTIVE));
        long total = byStatus.values().stream().mapToLong(Long::longValue).sum();
        long finished = byStatus.getOrDefault("RESOLVED", 0L) + byStatus.getOrDefault("CLOSED", 0L);

        List<Object[]> times = complaints.resolutionTimes();
        double hours = times.stream().mapToLong(r -> Duration.between((LocalDateTime) r[0], (LocalDateTime) r[1]).toMinutes()).average().orElse(0) / 60.0;
        Object[] rating = complaints.ratingSummary().get(0);
        double average = rating[0] == null ? 0 : (Double) rating[0];
        long ratings = (Long) rating[1];

        LocalDate today = LocalDate.now(clock);
        List<LocalDateTime> filed = complaints.filedSince(today.minusDays(6).atStartOfDay());
        List<DayCount> week = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate day = today.minusDays(i);
            week.add(new DayCount(day, filed.stream().filter(t -> t.toLocalDate().equals(day)).count(),
                    times.stream().filter(r -> ((LocalDateTime) r[1]).toLocalDate().equals(day)).count()));
        }
        return new Statistics(total, byStatus.getOrDefault("OPEN", 0L), byStatus.getOrDefault("IN_PROGRESS", 0L),
                byStatus.getOrDefault("RESOLVED", 0L), byStatus.getOrDefault("CLOSED", 0L), complaints.countUnassigned(ACTIVE),
                loads().getOrDefault(agentUsername, 0L), complaints.countOlderThan(ACTIVE, now.minusDays(3)),
                total == 0 ? 0 : (int) Math.round(100.0 * finished / total), Math.round(hours * 10) / 10.0,
                Math.round(average * 10) / 10.0, ratings,
                Arrays.stream(Category.values()).map(c -> new Count(c.name(), byCategory.getOrDefault(c.name(), 0L))).collect(Collectors.toList()),
                Arrays.stream(Priority.values()).sorted(Comparator.reverseOrder()).map(p -> new Count(p.name(), byPriority.getOrDefault(p.name(), 0L)))
                        .collect(Collectors.toList()),
                week, byStatus.getOrDefault("WAITING_ON_CUSTOMER", 0L), byStatus.getOrDefault("WITHDRAWN", 0L), complaints.countOverdue(now));
    }

    // ---------- helpers ----------

    private Complaint lockOwn(Long id, String username) {
        Complaint complaint = complaints.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!complaint.getCustomer().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only change your own complaints");
        }
        return complaint;
    }

    private static void requireResolved(Complaint complaint) {
        if (complaint.getStatus() != ComplaintStatus.RESOLVED) {
            throw new InvalidStatusException("This complaint is " + label(complaint.getStatus()) + ", not waiting for your answer");
        }
    }

    private ComplaintResponse view(Complaint c) {
        return ComplaintResponse.from(c, now(), targets.reopenDays());
    }

    /** The rows for these ids, in the same order. */
    private List<ComplaintResponse> views(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Complaint> byId = complaints.findByIdIn(ids).stream().collect(Collectors.toMap(Complaint::getId, Function.identity()));
        return ids.stream().map(i -> view(byId.get(i))).toList();
    }

    private Map<String, Long> loads() {
        return complaints.activeLoads(ACTIVE).stream().collect(Collectors.toMap(r -> (String) r[0], r -> (Long) r[1]));
    }

    private static Map<String, Long> countsBy(List<Object[]> rows) {
        return rows.stream().collect(Collectors.toMap(r -> ((Enum<?>) r[0]).name(), r -> (Long) r[1]));
    }

    private void log(Complaint complaint, User actor, EventType type, ComplaintStatus status, String note) {
        events.save(new ComplaintEvent(complaint, actor, type, status, note, now()));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    /** The id inside a reference such as "CMP-2042" or "2042", or -1. */
    private static long numberIn(String search) {
        if (search == null) {
            return -1;
        }
        Matcher m = REFERENCE.matcher(search);
        return m.matches() && Long.parseLong(m.group(1)) > 2000 ? Long.parseLong(m.group(1)) - 2000 : -1;
    }

    private static String label(ComplaintStatus s) {
        return word(s);
    }

    private static String word(Enum<?> value) {
        return value.name().toLowerCase(Locale.ROOT).replace('_', ' ');
    }

    private static String clean(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    private User findUser(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Complaint not found with id " + id);
    }

    private <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
        try {
            return Enum.valueOf(type, value.trim().toUpperCase(Locale.ROOT).replace(' ', '_'));
        } catch (IllegalArgumentException ex) {
            throw new FieldValidationException(field, "Unknown " + field + " '" + value + "'");
        }
    }
}
