package com.hackathon.maintenance.service;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.maintenance.config.Targets;
import com.hackathon.maintenance.dto.CategoryStats;
import com.hackathon.maintenance.dto.Dashboard;
import com.hackathon.maintenance.dto.EventResponse;
import com.hackathon.maintenance.dto.NewRequest;
import com.hackathon.maintenance.dto.QueueCounts;
import com.hackathon.maintenance.dto.RequestResponse;
import com.hackathon.maintenance.dto.SimilarResponse;
import com.hackathon.maintenance.dto.TechnicianBody;
import com.hackathon.maintenance.dto.TechnicianResponse;
import com.hackathon.maintenance.entity.Category;
import com.hackathon.maintenance.entity.EventType;
import com.hackathon.maintenance.entity.MaintenanceRequest;
import com.hackathon.maintenance.entity.Priority;
import com.hackathon.maintenance.entity.RequestEvent;
import com.hackathon.maintenance.entity.RequestStatus;
import com.hackathon.maintenance.entity.Technician;
import com.hackathon.maintenance.entity.User;
import com.hackathon.maintenance.exception.BusinessRuleException;
import com.hackathon.maintenance.exception.ConflictException;
import com.hackathon.maintenance.exception.FieldValidationException;
import com.hackathon.maintenance.exception.ForbiddenActionException;
import com.hackathon.maintenance.exception.InvalidStatusException;
import com.hackathon.maintenance.exception.ResourceNotFoundException;
import com.hackathon.maintenance.repo.MaintenanceRequestRepository;
import com.hackathon.maintenance.repo.RequestEventRepository;
import com.hackathon.maintenance.repo.TechnicianRepository;
import com.hackathon.maintenance.repo.UserRepository;

/**
 * Maintenance requests, technician assignment, the status flow, each request's history and the manager's dashboard.
 *
 * Locking: every change to a request first takes its row lock (under READ_COMMITTED), so two managers cannot change the same request at
 * once. Assigning and making a technician unavailable take the technician's row lock first (then the request's), so a technician can never be
 * unavailable while holding a job. Linking a duplicate takes both requests' locks, lowest id first, so two managers linking the same pair
 * cannot deadlock.
 */
@Service
public class MaintenanceService {

    private static final List<RequestStatus> ACTIVE = List.of(RequestStatus.OPEN, RequestStatus.ASSIGNED, RequestStatus.IN_PROGRESS);
    private static final Pattern REFERENCE = Pattern.compile("(?i)^\\s*(?:mr-?)?(\\d{4,})\\s*$");

    private final MaintenanceRequestRepository requests;
    private final TechnicianRepository technicians;
    private final UserRepository users;
    private final RequestEventRepository events;
    private final Targets targets;
    private final Clock clock;

    public MaintenanceService(MaintenanceRequestRepository requests, TechnicianRepository technicians, UserRepository users,
                              RequestEventRepository events, Targets targets, Clock clock) {
        this.requests = requests;
        this.technicians = technicians;
        this.users = users;
        this.events = events;
        this.targets = targets;
        this.clock = clock;
    }

    // ---------- residents ----------

    @PreAuthorize("hasRole('RESIDENT')")
    @Transactional
    public RequestResponse raise(String username, NewRequest body) {
        User resident = user(username);
        Category category = parse(Category.class, body.category(), "category");
        Priority priority = parse(Priority.class, body.priority(), "priority");
        String location = body.location().trim();
        LocalDateTime now = now();
        long similar = requests.similar(category, normalize(location), ACTIVE).size();
        MaintenanceRequest saved = requests.save(new MaintenanceRequest(category, body.description().trim(), location, priority, resident, now,
                targets.dueAt(priority, now)));
        record(saved, EventType.REPORTED, resident, now).status(null, RequestStatus.OPEN);
        return RequestResponse.of(saved, now, false, residentActions(saved, now), similar);
    }

    /** Active requests already covering the same kind of problem in the same place, so a resident can see it has been reported. */
    @PreAuthorize("hasRole('RESIDENT')")
    @Transactional(readOnly = true)
    public SimilarResponse similar(String category, String location) {
        if (category == null || category.isBlank() || location == null || location.isBlank()) {
            return new SimilarResponse(0, List.of());
        }
        LocalDateTime now = now();
        List<MaintenanceRequest> found = requests.similar(parse(Category.class, category, "category"), normalize(location), ACTIVE);
        return new SimilarResponse(found.size(), found.stream().map(r -> new SimilarResponse.Item(RequestResponse.numberOf(r.getId()), r.getStatus().name(),
                r.getDescription().length() > 120 ? r.getDescription().substring(0, 117) + "..." : r.getDescription(), r.getReports(),
                Duration.between(r.getCreatedAt(), now).toDays())).toList());
    }

    @PreAuthorize("hasRole('RESIDENT')")
    @Transactional(readOnly = true)
    public List<RequestResponse> mine(String username, RequestStatus status, String search, Integer page, Integer size) {
        User resident = user(username);
        LocalDateTime now = now();
        return inOrder(requests.mineIds(resident, status, Paging.like(search), reference(search), Paging.of(page, size))).stream()
                .map(r -> forResident(r, now)).collect(Collectors.toList());
    }

    /** One request. Residents can only open their own. */
    @Transactional(readOnly = true)
    public RequestResponse detail(Long id, String username, boolean manager) {
        MaintenanceRequest request = requests.findWithPeopleById(id).orElseThrow(() -> notFound(id));
        checkViewable(request, username, manager);
        LocalDateTime now = now();
        return manager ? RequestResponse.from(request, now) : forResident(request, now);
    }

    /** The history of a request, oldest first. A resident does not see internal notes or which technician it was moved between. */
    @Transactional(readOnly = true)
    public List<EventResponse> events(Long id, String username, boolean manager) {
        MaintenanceRequest request = requests.findWithPeopleById(id).orElseThrow(() -> notFound(id));
        checkViewable(request, username, manager);
        return events.findByRequestIdOrderByAtAscIdAsc(id).stream()
                .filter(e -> manager || (!e.isInternal() && e.getType() != EventType.REASSIGNED))
                .map(EventResponse::from).toList();
    }

    /** A resident withdraws their own request while it is still open or assigned. */
    @PreAuthorize("hasRole('RESIDENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse cancel(Long id, String username, String reason) {
        MaintenanceRequest request = ownRequestForUpdate(id, username);
        RequestStatus before = request.getStatus();
        if (before != RequestStatus.OPEN && before != RequestStatus.ASSIGNED) {
            throw new InvalidStatusException("A request that is " + label(before) + " can no longer be cancelled"
                    + (before == RequestStatus.IN_PROGRESS ? ". Add a note instead." : ""));
        }
        LocalDateTime now = now();
        request.cancel(now);
        record(request, EventType.CANCELLED, request.getResident(), now).status(before, RequestStatus.CANCELLED).note(reason, false);
        return forResident(request, now);
    }

    /** A resident adds a detail to their own request while it is being dealt with. */
    @PreAuthorize("hasRole('RESIDENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse addNote(Long id, String username, String text) {
        MaintenanceRequest request = ownRequestForUpdate(id, username);
        if (!request.getStatus().isActive()) {
            throw new InvalidStatusException("A request that is " + label(request.getStatus()) + " can no longer take notes");
        }
        LocalDateTime now = now();
        request.touch(now);
        record(request, EventType.NOTE, request.getResident(), now).note(text, false);
        return forResident(request, now);
    }

    /** The resident says the work was done properly, which closes the request. */
    @PreAuthorize("hasRole('RESIDENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse confirm(Long id, String username) {
        MaintenanceRequest request = ownRequestForUpdate(id, username);
        if (request.getStatus() != RequestStatus.RESOLVED) {
            throw new InvalidStatusException("Only a resolved request can be confirmed; this one is " + label(request.getStatus()));
        }
        LocalDateTime now = now();
        request.moveTo(RequestStatus.CLOSED, null, now);
        record(request, EventType.CLOSED, request.getResident(), now).status(RequestStatus.RESOLVED, RequestStatus.CLOSED).note("Confirmed fixed by the resident", false);
        return forResident(request, now);
    }

    /** The resident says it was not fixed: back to in progress, for a limited time after it was resolved. A reason is required. */
    @PreAuthorize("hasRole('RESIDENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse reopen(Long id, String username, String reason) {
        MaintenanceRequest request = ownRequestForUpdate(id, username);
        if (reason == null || reason.isBlank()) {
            throw new FieldValidationException("reason", "Say what is still wrong");
        }
        if (request.getStatus() != RequestStatus.RESOLVED) {
            throw new InvalidStatusException("Only a resolved request can be reopened; this one is " + label(request.getStatus()));
        }
        LocalDateTime now = now();
        if (!canReopen(request, now)) {
            throw new BusinessRuleException("This was resolved more than " + targets.reopenDays() + " days ago. Please report the problem again.");
        }
        request.moveTo(RequestStatus.IN_PROGRESS, null, now);
        record(request, EventType.REOPENED, request.getResident(), now).status(RequestStatus.RESOLVED, RequestStatus.IN_PROGRESS).note(reason, false);
        return forResident(request, now);
    }

    public Map<String, Object> meta() {
        Map<String, Integer> hours = new LinkedHashMap<>();
        for (Priority p : Priority.values()) {
            hours.put(p.name(), targets.hoursFor(p));
        }
        return Map.of("categories", Arrays.stream(Category.values()).map(Enum::name).toList(),
                "priorities", Arrays.stream(Priority.values()).map(Enum::name).toList(),
                "statuses", Arrays.stream(RequestStatus.values()).map(Enum::name).toList(),
                "targetHours", hours, "reopenDays", targets.reopenDays());
    }

    // ---------- facility manager ----------

    /**
     * The queue, filtered, searched, sorted and paged in the database. sort is urgency (the default: active first, the most urgent then the
     * oldest; finished ones follow, newest first), oldest, newest or overdue. active=true shows only open, assigned and in-progress ones.
     */
    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(readOnly = true)
    public List<RequestResponse> queue(RequestStatus status, Boolean active, Priority priority, Category category, Long technicianId, String aging,
                                       Boolean overdue, String search, String sort, Integer page, Integer size) {
        LocalDateTime now = now();
        String bucket = aging == null || aging.isBlank() ? null : aging.trim().toUpperCase(Locale.ROOT);
        if (bucket != null && !List.of("FRESH", "AGING", "STALE").contains(bucket)) {
            throw new FieldValidationException("aging", "Aging must be FRESH, AGING or STALE");
        }
        List<Long> ids = requests.queueIds(status, active, ACTIVE, priority, category, technicianId, bucket, now.minusDays(2), now.minusDays(5),
                Boolean.TRUE.equals(overdue) ? Boolean.TRUE : null, now, Paging.like(search), reference(search), parseSort(sort), Paging.of(page, size));
        return inOrder(ids).stream().map(r -> RequestResponse.from(r, now)).collect(Collectors.toList());
    }

    /** What the queue's tabs show, in one grouped query. */
    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(readOnly = true)
    public QueueCounts counts() {
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (RequestStatus s : RequestStatus.values()) {
            byStatus.put(s.name(), 0L);
        }
        for (Object[] row : requests.countByStatus()) {
            byStatus.put(((RequestStatus) row[0]).name(), (Long) row[1]);
        }
        long attention = ACTIVE.stream().mapToLong(s -> byStatus.get(s.name())).sum();
        return new QueueCounts(byStatus, attention, requests.countOverdue(ACTIVE, now()));
    }

    /** Assigns (or reassigns) a technician. An open request becomes ASSIGNED. */
    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse assign(Long id, Long technicianId) {
        return assign(id, technicianId, false);
    }

    /**
     * allowTradeMismatch must be true to assign someone whose trade differs from the request's category. A generalist (trade OTHER) is always
     * fine, and so is any technician for an OTHER request. Assigning the technician already on the request changes nothing.
     */
    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse assign(Long id, Long technicianId, boolean allowTradeMismatch) {
        // The technician's lock first, then the request's: the same order every time, and the one setActive takes.
        Technician technician = technicians.findByIdForUpdate(technicianId)
                .orElseThrow(() -> new FieldValidationException("technicianId", "That technician does not exist"));
        MaintenanceRequest request = requests.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!request.getStatus().isActive()) {
            throw new InvalidStatusException("A " + label(request.getStatus()) + " request cannot be assigned");
        }
        if (!technician.isActive()) {
            throw new BusinessRuleException(technician.getName() + " is not available for new work");
        }
        Technician current = request.getTechnician();
        LocalDateTime now = now();
        if (current != null && current.getId().equals(technician.getId())) {
            return RequestResponse.from(request, now);
        }
        boolean mismatch = technician.getTrade() != Category.OTHER && request.getCategory() != Category.OTHER && technician.getTrade() != request.getCategory();
        if (mismatch && !allowTradeMismatch) {
            throw new ConflictException(technician.getName() + " is " + withArticle(label(technician.getTrade())) + " technician and this is "
                    + withArticle(label(request.getCategory())) + " request. Confirm to assign anyway.");
        }
        RequestStatus before = request.getStatus();
        request.assignTo(technician, mismatch, now);
        RequestEvent event = record(request, current == null ? EventType.ASSIGNED : EventType.REASSIGNED, currentUser(), now)
                .status(before, request.getStatus()).technicians(current == null ? null : current.getName(), technician.getName());
        if (mismatch) {
            event.note("Assigned although the trade differs (confirmed)", true);
        }
        return RequestResponse.from(request, now);
    }

    /**
     * ASSIGNED to IN_PROGRESS to RESOLVED to CLOSED. Resolving needs notes; ASSIGNED itself only comes from assigning. A remark sent with any
     * change is kept in the history (and the resident sees it); only a resolve also stores it as the resolution notes.
     */
    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse updateStatus(Long id, String target, String notes) {
        MaintenanceRequest request = requests.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        RequestStatus next = parse(RequestStatus.class, target, "status");
        RequestStatus current = request.getStatus();
        if (current == RequestStatus.CLOSED || current == RequestStatus.CANCELLED) {
            throw new InvalidStatusException("This request is " + label(current) + " and cannot be changed");
        }
        if (next == RequestStatus.ASSIGNED) {
            throw new BusinessRuleException("Assign a technician to move a request to assigned");
        }
        if (!current.next().contains(next)) {
            String allowed = current == RequestStatus.OPEN ? "assigned (by choosing a technician)"
                    : current.next().stream().map(this::label).collect(Collectors.joining(" or "));
            throw new InvalidStatusException("A request that is " + label(current) + " can only move to " + allowed + ", not " + label(next));
        }
        String text = notes == null || notes.isBlank() ? null : notes.trim();
        if (next == RequestStatus.RESOLVED && text == null) {
            throw new FieldValidationException("notes", "Resolution notes are required when resolving a request");
        }
        LocalDateTime now = now();
        request.moveTo(next, text, now);
        EventType type = switch (next) {
            case IN_PROGRESS -> current == RequestStatus.RESOLVED ? EventType.REOPENED : EventType.STARTED;
            case RESOLVED -> EventType.RESOLVED;
            default -> EventType.CLOSED;
        };
        record(request, type, currentUser(), now).status(current, next).note(text, false);
        return RequestResponse.from(request, now);
    }

    /** A note from a manager. internal keeps it from the resident. Allowed in any state, so a closed request can still be annotated. */
    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse addManagerNote(Long id, String text, boolean internal) {
        MaintenanceRequest request = requests.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        LocalDateTime now = now();
        request.touch(now);
        record(request, EventType.NOTE, currentUser(), now).note(text, internal);
        return RequestResponse.from(request, now);
    }

    /**
     * Closes a request as a repeat of another that is still being dealt with, and counts the report on the original. Nothing is lost: the
     * duplicate keeps its own history and the original's reports total goes up.
     */
    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse markDuplicate(Long id, Long originalId) {
        if (id.equals(originalId)) {
            throw new BusinessRuleException("A request cannot be a duplicate of itself");
        }
        // lowest id first, always
        MaintenanceRequest first = requests.findByIdForUpdate(Math.min(id, originalId)).orElseThrow(() -> notFound(Math.min(id, originalId)));
        MaintenanceRequest second = requests.findByIdForUpdate(Math.max(id, originalId)).orElseThrow(() -> notFound(Math.max(id, originalId)));
        MaintenanceRequest duplicate = first.getId().equals(id) ? first : second;
        MaintenanceRequest original = first.getId().equals(id) ? second : first;
        if (!duplicate.getStatus().isActive()) {
            throw new InvalidStatusException("A request that is " + label(duplicate.getStatus()) + " cannot be marked as a duplicate");
        }
        if (!original.getStatus().isActive()) {
            throw new InvalidStatusException(RequestResponse.numberOf(originalId) + " is already " + label(original.getStatus())
                    + ", so it cannot take a duplicate. Pick the request that is still being dealt with.");
        }
        LocalDateTime now = now();
        RequestStatus before = duplicate.getStatus();
        int reports = duplicate.getReports();
        duplicate.closeAsDuplicateOf(originalId, now);
        original.addReports(reports, now);
        User by = currentUser();
        record(duplicate, EventType.DUPLICATE_OF, by, now).status(before, RequestStatus.CLOSED).note("Duplicate of " + RequestResponse.numberOf(originalId), false);
        record(original, EventType.DUPLICATE_FOUND, by, now).note(RequestResponse.numberOf(id) + " reported the same problem and was linked here", false);
        return RequestResponse.from(duplicate, now);
    }

    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(readOnly = true)
    public List<TechnicianResponse> technicians() {
        Map<Long, Long> load = activeJobs();
        return technicians.findAllByOrderByNameAsc().stream().map(t -> TechnicianResponse.from(t, load.getOrDefault(t.getId(), 0L))).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional
    public TechnicianResponse addTechnician(TechnicianBody body) {
        String name = body.name().trim();
        if (technicians.existsByNameIgnoreCase(name)) {
            throw new FieldValidationException("name", name + " is already on the list");
        }
        Category trade = parse(Category.class, body.trade(), "trade");
        try {
            Technician saved = technicians.saveAndFlush(new Technician(name, trade, phone(body)));
            return TechnicianResponse.from(saved, 0);
        } catch (DataIntegrityViolationException ex) { // added at the same moment
            throw new FieldValidationException("name", name + " is already on the list");
        }
    }

    /** Changes a technician's name, trade or phone. The name stays unique; the technician may have active jobs. */
    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TechnicianResponse updateTechnician(Long id, TechnicianBody body) {
        Technician technician = technicians.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Technician not found with id " + id));
        String name = body.name().trim();
        if (technicians.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new FieldValidationException("name", name + " is already on the list");
        }
        technician.update(name, parse(Category.class, body.trade(), "trade"), phone(body));
        try {
            technicians.flush();
        } catch (DataIntegrityViolationException ex) {
            throw new FieldValidationException("name", name + " is already on the list");
        }
        return TechnicianResponse.from(technician, requests.countActiveJobs(id, ACTIVE));
    }

    /** The technician's lock is taken first, so this cannot interleave with an assignment to the same person. */
    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TechnicianResponse setActive(Long id, boolean active) {
        Technician technician = technicians.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Technician not found with id " + id));
        long jobs = requests.countActiveJobs(id, ACTIVE);
        if (!active && jobs > 0) {
            throw new BusinessRuleException(technician.getName() + " still has " + jobs + " active job" + (jobs == 1 ? "" : "s") + ". Reassign them first.");
        }
        technician.setActive(active);
        return TechnicianResponse.from(technician, jobs);
    }

    /** All the figures come from grouped queries, not from loading every request. */
    @PreAuthorize("hasRole('FACILITY_MANAGER')")
    @Transactional(readOnly = true)
    public Dashboard dashboard() {
        LocalDateTime now = now();
        Map<RequestStatus, Long> byStatus = new EnumMap<>(RequestStatus.class);
        for (Object[] row : requests.countByStatus()) {
            byStatus.put((RequestStatus) row[0], (Long) row[1]);
        }
        long fresh = requests.countCreatedAfter(ACTIVE, now.minusDays(2));
        long aging = requests.countCreatedBetween(ACTIVE, now.minusDays(5), now.minusDays(2));
        long stale = requests.countCreatedBefore(ACTIVE, now.minusDays(5));

        List<Object[]> times = requests.resolutionTimes();
        double hours = times.stream().mapToLong(t -> Duration.between((LocalDateTime) t[0], (LocalDateTime) t[1]).toMinutes()).average().orElse(0) / 60.0;

        Map<Category, long[]> perCategory = new EnumMap<>(Category.class); // total, active, resolved
        for (Object[] row : requests.countByCategoryAndStatus()) {
            long[] c = perCategory.computeIfAbsent((Category) row[0], k -> new long[3]);
            RequestStatus status = (RequestStatus) row[1];
            long n = (Long) row[2];
            c[0] += n;
            if (status.isActive()) {
                c[1] += n;
            } else if (status == RequestStatus.RESOLVED || status == RequestStatus.CLOSED) {
                c[2] += n;
            }
        }
        List<CategoryStats> categories = Arrays.stream(Category.values()).map(c -> {
            long[] v = perCategory.getOrDefault(c, new long[3]);
            return new CategoryStats(c.name(), v[0], v[1], v[2]);
        }).collect(Collectors.toList());

        return new Dashboard(byStatus.getOrDefault(RequestStatus.OPEN, 0L), byStatus.getOrDefault(RequestStatus.ASSIGNED, 0L),
                byStatus.getOrDefault(RequestStatus.IN_PROGRESS, 0L), byStatus.getOrDefault(RequestStatus.RESOLVED, 0L),
                byStatus.getOrDefault(RequestStatus.CLOSED, 0L), fresh, aging, stale,
                requests.countByPriorityAndStatusIn(Priority.EMERGENCY, ACTIVE), Math.round(hours * 10) / 10.0, categories, technicians(),
                byStatus.getOrDefault(RequestStatus.CANCELLED, 0L), requests.countOverdue(ACTIVE, now));
    }

    // ---------- helpers ----------

    /** "Now" in the society's time zone, cut to microseconds because that is all the database keeps. */
    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private User currentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return user(authentication == null ? null : authentication.getName());
    }

    /** Adds a line to the request's history and returns it for the details to be filled in. */
    private RequestEvent record(MaintenanceRequest request, EventType type, User by, LocalDateTime at) {
        return events.save(new RequestEvent(request, type, by.getFullname(), by.getRole().name(), at));
    }

    private MaintenanceRequest ownRequestForUpdate(Long id, String username) {
        MaintenanceRequest request = requests.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!request.getResident().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only change your own requests");
        }
        return request;
    }

    private void checkViewable(MaintenanceRequest request, String username, boolean manager) {
        if (!manager && !request.getResident().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only view your own requests");
        }
    }

    private RequestResponse forResident(MaintenanceRequest r, LocalDateTime now) {
        return RequestResponse.of(r, now, false, residentActions(r, now), 0);
    }

    private List<String> residentActions(MaintenanceRequest r, LocalDateTime now) {
        return switch (r.getStatus()) {
            case OPEN, ASSIGNED -> List.of("CANCEL", "NOTE");
            case IN_PROGRESS -> List.of("NOTE");
            case RESOLVED -> canReopen(r, now) ? List.of("CONFIRM", "REOPEN") : List.of("CONFIRM");
            default -> List.of();
        };
    }

    private boolean canReopen(MaintenanceRequest r, LocalDateTime now) {
        return r.getResolvedAt() != null && !now.isAfter(r.getResolvedAt().plusDays(targets.reopenDays()));
    }

    /** The rows for these ids, in the same order. */
    private List<MaintenanceRequest> inOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, MaintenanceRequest> byId = requests.findByIdIn(ids).stream().collect(Collectors.toMap(MaintenanceRequest::getId, Function.identity()));
        return ids.stream().map(byId::get).filter(r -> r != null).toList();
    }

    private Map<Long, Long> activeJobs() {
        return requests.activeJobsByTechnician(ACTIVE).stream().collect(Collectors.toMap(row -> (Long) row[0], row -> (Long) row[1]));
    }

    private String phone(TechnicianBody body) {
        return body.phone() == null || body.phone().isBlank() ? null : body.phone().trim();
    }

    private String normalize(String location) {
        return location.trim().toLowerCase(Locale.ROOT);
    }

    /** MR-3042 (or just 3042) stands for request 42. Null when the text is not a reference. */
    private Long reference(String search) {
        if (search == null) {
            return null;
        }
        Matcher m = REFERENCE.matcher(search);
        if (!m.matches()) {
            return null;
        }
        long id = Long.parseLong(m.group(1)) - 3000;
        return id > 0 ? id : null;
    }

    private String parseSort(String sort) {
        String value = sort == null || sort.isBlank() ? "urgency" : sort.trim().toLowerCase(Locale.ROOT);
        if (!List.of("urgency", "oldest", "newest", "overdue").contains(value)) {
            throw new FieldValidationException("sort", "Sort must be urgency, oldest, newest or overdue");
        }
        return value;
    }

    private String withArticle(String word) {
        return ("aeiou".indexOf(word.charAt(0)) >= 0 ? "an " : "a ") + word;
    }

    private String label(Enum<?> e) {
        return e.name().toLowerCase(Locale.ROOT).replace('_', ' ');
    }

    private ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Request not found with id " + id);
    }

    private <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
        try {
            return Enum.valueOf(type, value.trim().toUpperCase(Locale.ROOT).replace(' ', '_'));
        } catch (IllegalArgumentException | NullPointerException ex) {
            throw new FieldValidationException(field, "Unknown " + field + " '" + value + "'");
        }
    }
}
