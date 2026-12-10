package com.hackathon.helpdesk.service;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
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

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.helpdesk.config.Sla;
import com.hackathon.helpdesk.dto.AgentDashboard;
import com.hackathon.helpdesk.dto.AgentResponse;
import com.hackathon.helpdesk.dto.CommentResponse;
import com.hackathon.helpdesk.dto.Count;
import com.hackathon.helpdesk.dto.EventResponse;
import com.hackathon.helpdesk.dto.FileContent;
import com.hackathon.helpdesk.dto.QueueCounts;
import com.hackathon.helpdesk.dto.SimilarResponse;
import com.hackathon.helpdesk.dto.TicketDetail;
import com.hackathon.helpdesk.dto.TicketRequest;
import com.hackathon.helpdesk.dto.TicketResponse;
import com.hackathon.helpdesk.entity.Attachment;
import com.hackathon.helpdesk.entity.Category;
import com.hackathon.helpdesk.entity.EventType;
import com.hackathon.helpdesk.entity.Priority;
import com.hackathon.helpdesk.entity.Role;
import com.hackathon.helpdesk.entity.Ticket;
import com.hackathon.helpdesk.entity.TicketComment;
import com.hackathon.helpdesk.entity.TicketEvent;
import com.hackathon.helpdesk.entity.TicketStatus;
import com.hackathon.helpdesk.entity.User;
import com.hackathon.helpdesk.exception.BusinessRuleException;
import com.hackathon.helpdesk.exception.ConflictException;
import com.hackathon.helpdesk.exception.FieldValidationException;
import com.hackathon.helpdesk.exception.ForbiddenActionException;
import com.hackathon.helpdesk.exception.InvalidStatusException;
import com.hackathon.helpdesk.exception.ResourceNotFoundException;
import com.hackathon.helpdesk.repo.AttachmentRepository;
import com.hackathon.helpdesk.repo.TicketCommentRepository;
import com.hackathon.helpdesk.repo.TicketEventRepository;
import com.hackathon.helpdesk.repo.TicketRepository;
import com.hackathon.helpdesk.repo.UserRepository;

/**
 * Tickets, their conversation and history, attachments, assignment and the status flow. Every change to a ticket first takes its row lock
 * (under READ_COMMITTED), so two agents, or an agent and the employee, cannot change the same ticket at once.
 */
@Service
public class TicketService {

    static final int MAX_ATTACHMENTS = 3;
    static final int MAX_FILE_BYTES = 5 * 1024 * 1024;
    private static final EnumSet<TicketStatus> ACTIVE = EnumSet.of(TicketStatus.OPEN, TicketStatus.IN_PROGRESS, TicketStatus.WAITING_ON_EMPLOYEE);
    private static final EnumSet<TicketStatus> ALL = EnumSet.allOf(TicketStatus.class);
    private static final Pattern REFERENCE = Pattern.compile("(?i)\\s*(?:hd-)?(\\d{1,12})\\s*");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    private final TicketRepository tickets;
    private final TicketCommentRepository comments;
    private final UserRepository users;
    private final TicketEventRepository events;
    private final AttachmentRepository attachments;
    private final Sla sla;
    private final Clock clock;
    private final int reopenDays;

    public TicketService(TicketRepository tickets, TicketCommentRepository comments, UserRepository users, TicketEventRepository events,
                         AttachmentRepository attachments, Sla sla, Clock clock, @Value("${app.reopen-days:5}") int reopenDays) {
        this.tickets = tickets;
        this.comments = comments;
        this.users = users;
        this.events = events;
        this.attachments = attachments;
        this.sla = sla;
        this.clock = clock;
        this.reopenDays = reopenDays;
    }

    // ---------- employee ----------

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional
    public TicketResponse create(String username, TicketRequest request) {
        User requester = findUser(username);
        Category category = parse(Category.class, request.category(), "category");
        Priority priority = parse(Priority.class, request.priority(), "priority");
        LocalDateTime now = now();
        Ticket ticket = new Ticket(request.title().trim(), request.description().trim(), category, priority, requester);
        ticket.startedAt(now);
        ticket.setDueAt(sla.due(priority, now, 0));
        Ticket saved = tickets.save(ticket);
        log(saved, requester, EventType.RAISED, null);
        return view(saved, 0);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<TicketResponse> mine(String username, TicketStatus status, String search) {
        return mineList(username, status, search, null, null);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<TicketResponse> mine(String username, TicketStatus status, String search, Integer page, Integer size) {
        return mineList(username, status, search, page, size);
    }

    private List<TicketResponse> mineList(String username, TicketStatus status, String search, Integer page, Integer size) {
        findUser(username);
        return views(tickets.mineIds(username, status == null ? ALL : EnumSet.of(status), Paging.like(search), numberIn(search),
                Paging.of(page, size)), false);
    }

    /** The employee's own unfinished tickets in this category, shown before they raise another. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public SimilarResponse similar(String username, String category) {
        List<Long> ids = tickets.similarIds(username, parse(Category.class, category, "category"), ACTIVE);
        return new SimilarResponse(ids.size(), views(ids.stream().limit(3).toList(), false));
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TicketResponse cancel(Long id, String username, String reason) {
        Ticket ticket = lockOwn(id, username);
        if (ticket.getStatus() != TicketStatus.OPEN) {
            throw new InvalidStatusException("Only a ticket nobody has started on can be cancelled. Add a comment instead.");
        }
        ticket.moveTo(TicketStatus.CANCELLED, null, now());
        log(ticket, findUser(username), EventType.CANCELLED, clean(reason));
        return view(ticket, 0);
    }

    /** "That fixed it": closes the ticket. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TicketResponse confirm(Long id, String username) {
        Ticket ticket = lockOwn(id, username);
        requireResolved(ticket);
        ticket.moveTo(TicketStatus.CLOSED, null, now());
        log(ticket, findUser(username), EventType.CLOSED, "Confirmed as fixed");
        return view(ticket, 0);
    }

    /** "Still broken": back to work with a new deadline, within the window. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TicketResponse reopen(Long id, String username, String reason) {
        Ticket ticket = lockOwn(id, username);
        requireResolved(ticket);
        String text = clean(reason);
        if (text == null) {
            throw new FieldValidationException("reason", "Say what is still wrong");
        }
        LocalDateTime now = now();
        if (!now.isBefore(ticket.getResolvedAt().plusDays(reopenDays))) {
            throw new BusinessRuleException("The " + reopenDays + " days to reopen have passed. Please raise a new ticket.");
        }
        ticket.reopen(sla.due(ticket.getPriority(), now, 0), now);
        log(ticket, findUser(username), EventType.REOPENED, text);
        return view(ticket, 0);
    }

    // ---------- both ----------

    /** A ticket with its conversation, history and files. Employees only see their own tickets and no internal notes. */
    @Transactional(readOnly = true)
    public TicketDetail detail(Long id, String username, boolean agent) {
        Ticket ticket = tickets.findWithPeopleById(id).orElseThrow(() -> notFound(id));
        if (!agent && !ticket.getRequester().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only view your own tickets");
        }
        List<CommentResponse> thread = comments.findByTicketOrderByCreatedAtAsc(ticket).stream()
                .filter(c -> agent || !c.isInternalNote()).map(CommentResponse::from).collect(Collectors.toList());
        List<EventResponse> history = events.findByTicketOrderByHappenedAtAscIdAsc(ticket).stream().map(EventResponse::from).toList();
        return new TicketDetail(view(ticket, thread.size()), thread, history, attachments.infoFor(id));
    }

    /** A message. The employee answering a question puts the ticket back to work and restarts its clock. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CommentResponse comment(Long id, String username, boolean agent, String body, boolean internal) {
        Ticket ticket = tickets.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        User author = findUser(username);
        if (!agent && !ticket.getRequester().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only comment on your own tickets");
        }
        if (internal && !agent) {
            throw new ForbiddenActionException("Only support agents can add internal notes");
        }
        if (ticket.getStatus().isFinal()) {
            throw new InvalidStatusException("This ticket is " + label(ticket.getStatus()) + ", so it cannot take new comments");
        }
        LocalDateTime now = now();
        TicketComment comment = new TicketComment(ticket, author, body.trim(), internal);
        comment.setCreatedAt(now);
        CommentResponse saved = CommentResponse.from(comments.save(comment));
        if (!agent && ticket.getStatus() == TicketStatus.WAITING_ON_EMPLOYEE) {
            resume(ticket, now);
            ticket.moveTo(TicketStatus.IN_PROGRESS, null, now);
            log(ticket, author, EventType.RESUMED, "The employee replied");
        } else {
            ticket.touch(now);
        }
        return saved;
    }

    /** A screenshot or log. Its type comes from its content, never from the name or header the client sends. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TicketDetail attach(Long id, String username, boolean agent, String fileName, byte[] data) {
        Ticket ticket = tickets.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!agent && !ticket.getRequester().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only add files to your own tickets");
        }
        if (ticket.getStatus().isFinal()) {
            throw new InvalidStatusException("This ticket is " + label(ticket.getStatus()) + ", so it cannot take files");
        }
        if (data == null || data.length == 0) {
            throw new FieldValidationException("file", "Choose a file");
        }
        if (data.length > MAX_FILE_BYTES) {
            throw new FieldValidationException("file", "The file must be 5 MB or smaller");
        }
        String type = typeOf(data);
        if (type == null) {
            throw new FieldValidationException("file", "The file must be a PNG, JPEG, PDF or plain text file");
        }
        if (attachments.countFor(id) >= MAX_ATTACHMENTS) {
            throw new BusinessRuleException("A ticket can have at most " + MAX_ATTACHMENTS + " files");
        }
        LocalDateTime now = now();
        String name = safeName(fileName, type);
        attachments.save(new Attachment(ticket, name, type, data, username, now));
        ticket.touch(now);
        log(ticket, findUser(username), EventType.ATTACHED, name);
        return detail(id, username, agent);
    }

    @Transactional(readOnly = true)
    public FileContent attachment(Long id, Long attachmentId, String username, boolean agent) {
        Attachment a = attachments.findById(attachmentId).filter(x -> x.getTicket().getId().equals(id))
                .filter(x -> agent || x.getTicket().getRequester().getUsername().equals(username))
                .orElseThrow(() -> new ResourceNotFoundException("File not found"));
        return new FileContent(a.getFileName(), a.getContentType(), a.getData());
    }

    public Map<String, Object> meta() {
        return Map.of("categories", Arrays.stream(Category.values()).map(Enum::name).toList(),
                "priorities", Arrays.stream(Priority.values()).map(p -> Map.of("name", p.name(), "slaHours", p.getSlaHours())).toList());
    }

    // ---------- agent ----------

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(readOnly = true)
    public List<TicketResponse> queue(String agentUsername, TicketStatus status, Priority priority, String assignee, String search) {
        return queueList(agentUsername, status, false, priority, assignee, false, search, null, null);
    }

    /** The queue: unfinished tickets first, the nearest deadline on top. */
    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(readOnly = true)
    public List<TicketResponse> queue(String agentUsername, TicketStatus status, boolean activeOnly, Priority priority, String assignee,
                                      boolean overdue, String search, Integer page, Integer size) {
        return queueList(agentUsername, status, activeOnly, priority, assignee, overdue, search, page, size);
    }

    private List<TicketResponse> queueList(String me, TicketStatus status, boolean activeOnly, Priority priority, String assignee,
                                           boolean overdue, String search, Integer page, Integer size) {
        boolean unassigned = "unassigned".equalsIgnoreCase(assignee);
        String owner = unassigned || assignee == null || assignee.isBlank() ? null : "me".equalsIgnoreCase(assignee) ? me : assignee;
        EnumSet<TicketStatus> statuses = status != null ? EnumSet.of(status) : activeOnly ? ACTIVE : ALL;
        return views(tickets.queueIds(statuses, ACTIVE, priority, unassigned, owner, overdue, now(), Paging.like(search), numberIn(search),
                Paging.of(page, size)), true);
    }

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(readOnly = true)
    public QueueCounts counts(String agentUsername) {
        Map<String, Long> byStatus = countsBy(tickets.countsByStatus());
        long total = byStatus.values().stream().mapToLong(Long::longValue).sum();
        long active = ACTIVE.stream().mapToLong(s -> byStatus.getOrDefault(s.name(), 0L)).sum();
        return new QueueCounts(byStatus, total, active, tickets.countOverdue(now()), loads().getOrDefault(agentUsername, 0L),
                tickets.countUnassigned(ACTIVE));
    }

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TicketResponse assign(Long id, String assigneeUsername) {
        Ticket ticket = tickets.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!ticket.getStatus().isActive()) {
            throw new InvalidStatusException("A " + label(ticket.getStatus()) + " ticket cannot be reassigned");
        }
        User actor = findUser(SecurityContextHolder.getContext().getAuthentication().getName());
        if (assigneeUsername == null || assigneeUsername.isBlank()) {
            if (ticket.getStatus() != TicketStatus.OPEN) {
                throw new BusinessRuleException("Work has started on this ticket, so it needs an owner. Reassign it instead.");
            }
            ticket.assignTo(null, now());
            log(ticket, actor, EventType.UNASSIGNED, null);
        } else {
            User agent = users.findByUsername(assigneeUsername.trim())
                    .filter(u -> u.getRole() == Role.SUPPORT_AGENT)
                    .orElseThrow(() -> new FieldValidationException("assignee", "'" + assigneeUsername + "' is not a support agent"));
            ticket.assignTo(agent, now());
            log(ticket, actor, EventType.ASSIGNED, "Assigned to " + agent.getFullname());
        }
        return view(ticket, 0);
    }

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TicketResponse updateStatus(Long id, String target, String note, String actorUsername) {
        return move(id, target, note, false, actorUsername);
    }

    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TicketResponse updateStatus(Long id, String target, String note, boolean confirmNotMine, String actorUsername) {
        return move(id, target, note, confirmNotMine, actorUsername);
    }

    /**
     * Resolving needs a note; waiting needs the question; closing before the employee's window is over needs a reason; resolving a
     * colleague's ticket needs a confirmation. Starting work takes the ticket if nobody owns it yet.
     */
    private TicketResponse move(Long id, String target, String note, boolean confirmNotMine, String actorUsername) {
        Ticket ticket = tickets.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        TicketStatus next = parse(TicketStatus.class, target, "status");
        TicketStatus current = ticket.getStatus();
        if (current == TicketStatus.CLOSED) {
            throw new InvalidStatusException("This ticket is closed and cannot be reopened");
        }
        if (current == TicketStatus.CANCELLED) {
            throw new InvalidStatusException("The employee cancelled this ticket");
        }
        if (!current.next().contains(next)) {
            String allowed = current.next().stream().map(TicketService::label).collect(Collectors.joining(" or "));
            throw new InvalidStatusException("A ticket that is " + label(current) + " can only move to " + allowed + ", not " + label(next));
        }
        String text = clean(note);
        LocalDateTime now = now();
        if (next == TicketStatus.RESOLVED && text == null) {
            throw new FieldValidationException("note", "Describe how the problem was resolved");
        }
        if (next == TicketStatus.WAITING_ON_EMPLOYEE && text == null) {
            throw new FieldValidationException("note", "Say what you need from the employee");
        }
        if (next == TicketStatus.CLOSED && text == null) {
            LocalDateTime until = ticket.getResolvedAt().plusDays(reopenDays);
            if (now.isBefore(until)) {
                throw new FieldValidationException("note", "The employee has until " + DAY.format(until) + " to reply. Give a reason to close it now.");
            }
        }
        User actor = findUser(actorUsername);
        if (next == TicketStatus.RESOLVED && !confirmNotMine && ticket.getAssignee() != null && !ticket.getAssignee().getId().equals(actor.getId())) {
            throw new ConflictException("This ticket is assigned to " + ticket.getAssignee().getFullname() + ". Confirm to resolve it anyway.");
        }
        if (next == TicketStatus.IN_PROGRESS && ticket.getAssignee() == null) {
            ticket.assignTo(actor, now);
        }
        EventType type;
        if (current == TicketStatus.RESOLVED && next == TicketStatus.IN_PROGRESS) {
            ticket.reopen(sla.due(ticket.getPriority(), now, 0), now);
            type = EventType.REOPENED;
        } else {
            if (current == TicketStatus.WAITING_ON_EMPLOYEE) {
                resume(ticket, now);
            }
            ticket.moveTo(next, text, now);
            type = switch (next) {
                case IN_PROGRESS -> current == TicketStatus.WAITING_ON_EMPLOYEE ? EventType.RESUMED : EventType.STARTED;
                case WAITING_ON_EMPLOYEE -> EventType.WAITING;
                case RESOLVED -> EventType.RESOLVED;
                default -> EventType.CLOSED;
            };
        }
        log(ticket, actor, type, text);
        return view(ticket, 0);
    }

    /** Corrects the category or priority; the deadline moves with the priority. */
    @PreAuthorize("hasRole('SUPPORT_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TicketResponse triage(Long id, String category, String priority, String actorUsername) {
        Ticket ticket = tickets.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!ticket.getStatus().isActive()) {
            throw new InvalidStatusException("A " + label(ticket.getStatus()) + " ticket can no longer be changed");
        }
        Category newCategory = category == null || category.isBlank() ? ticket.getCategory() : parse(Category.class, category, "category");
        Priority newPriority = priority == null || priority.isBlank() ? ticket.getPriority() : parse(Priority.class, priority, "priority");
        List<String> changes = new ArrayList<>();
        if (newCategory != ticket.getCategory()) {
            changes.add("category " + word(ticket.getCategory()) + " → " + word(newCategory));
        }
        LocalDateTime due = ticket.getDueAt();
        if (newPriority != ticket.getPriority()) {
            changes.add("priority " + word(ticket.getPriority()) + " → " + word(newPriority));
            due = sla.due(newPriority, ticket.getSlaStart(), ticket.getPausedMinutes());
        }
        if (!changes.isEmpty()) {
            ticket.triage(newCategory, newPriority, due, now());
            log(ticket, findUser(actorUsername), EventType.TRIAGED, String.join("; ", changes));
        }
        return view(ticket, 0);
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
    public AgentDashboard dashboard(String agentUsername) {
        LocalDateTime now = now();
        Map<String, Long> byStatus = countsBy(tickets.countsByStatus());
        Map<String, Long> byPriority = countsBy(tickets.countsByPriority(ACTIVE));
        Map<String, Long> byCategory = countsBy(tickets.countsByCategory());
        List<String> states = tickets.findByStatusIn(ACTIVE).stream().map(t -> TicketResponse.slaState(t, now, sla)).toList();
        double hours = tickets.resolutionTimes().stream()
                .mapToLong(r -> Duration.between((LocalDateTime) r[0], (LocalDateTime) r[1]).toMinutes()).average().orElse(0) / 60.0;
        List<Count> priorities = Arrays.stream(Priority.values()).sorted(Comparator.reverseOrder())
                .map(p -> new Count(p.name(), byPriority.getOrDefault(p.name(), 0L))).collect(Collectors.toList());
        List<Count> categories = Arrays.stream(Category.values()).map(c -> new Count(c.name(), byCategory.getOrDefault(c.name(), 0L)))
                .collect(Collectors.toList());
        return new AgentDashboard(byStatus.getOrDefault("OPEN", 0L), byStatus.getOrDefault("IN_PROGRESS", 0L),
                byStatus.getOrDefault("RESOLVED", 0L), byStatus.getOrDefault("CLOSED", 0L), tickets.countUnassigned(ACTIVE),
                loads().getOrDefault(agentUsername, 0L), states.stream().filter("BREACHED"::equals).count(),
                states.stream().filter("AT_RISK"::equals).count(), Math.round(hours * 10) / 10.0, priorities, categories);
    }

    // ---------- helpers ----------

    private void resume(Ticket ticket, LocalDateTime now) {
        if (ticket.getWaitingSince() == null) {
            return;
        }
        long waited = sla.between(ticket.getPriority(), ticket.getWaitingSince(), now);
        ticket.resumeClock(waited, sla.due(ticket.getPriority(), ticket.getSlaStart(), ticket.getPausedMinutes() + waited));
    }

    private Ticket lockOwn(Long id, String username) {
        Ticket ticket = tickets.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!ticket.getRequester().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only change your own tickets");
        }
        return ticket;
    }

    private static void requireResolved(Ticket ticket) {
        if (ticket.getStatus() != TicketStatus.RESOLVED) {
            throw new InvalidStatusException("This ticket is " + label(ticket.getStatus()) + ", not waiting for your answer");
        }
    }

    private TicketResponse view(Ticket t, long commentCount) {
        return TicketResponse.from(t, commentCount, now(), sla, reopenDays);
    }

    /** The rows for these ids, in the same order, with their comment counts looked up once. */
    private List<TicketResponse> views(List<Long> ids, boolean agent) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Ticket> byId = tickets.findByIdIn(ids).stream().collect(Collectors.toMap(Ticket::getId, Function.identity()));
        Map<Long, Long> counts = comments.countsFor(ids, agent).stream().collect(Collectors.toMap(r -> (Long) r[0], r -> (Long) r[1]));
        return ids.stream().map(i -> view(byId.get(i), counts.getOrDefault(i, 0L))).toList();
    }

    private Map<String, Long> loads() {
        return tickets.activeLoads(ACTIVE).stream().collect(Collectors.toMap(r -> (String) r[0], r -> (Long) r[1]));
    }

    private static Map<String, Long> countsBy(List<Object[]> rows) {
        return rows.stream().collect(Collectors.toMap(r -> ((Enum<?>) r[0]).name(), r -> (Long) r[1]));
    }

    private void log(Ticket ticket, User actor, EventType type, String note) {
        events.save(new TicketEvent(ticket, actor, type, note, now()));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    private static long numberIn(String search) {
        if (search == null) {
            return -1;
        }
        Matcher m = REFERENCE.matcher(search);
        return m.matches() && Long.parseLong(m.group(1)) > 1000 ? Long.parseLong(m.group(1)) - 1000 : -1;
    }

    /** PDF, PNG and JPEG by their first bytes; text if it is valid UTF-8 without binary control characters. */
    static String typeOf(byte[] d) {
        if (d.length > 4 && d[0] == '%' && d[1] == 'P' && d[2] == 'D' && d[3] == 'F' && d[4] == '-') {
            return "application/pdf";
        }
        if (d.length > 8 && (d[0] & 0xFF) == 0x89 && d[1] == 'P' && d[2] == 'N' && d[3] == 'G' && d[4] == 13 && d[5] == 10 && d[6] == 26 && d[7] == 10) {
            return "image/png";
        }
        if (d.length > 3 && (d[0] & 0xFF) == 0xFF && (d[1] & 0xFF) == 0xD8 && (d[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        for (byte b : d) {
            if (b >= 0 && b < 32 && b != 9 && b != 10 && b != 13) {
                return null;
            }
        }
        try {
            StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(d));
            return "text/plain";
        } catch (CharacterCodingException e) {
            return null;
        }
    }

    private static String safeName(String name, String type) {
        String base = name == null ? "" : name.replaceAll("[^A-Za-z0-9._ -]", "_").trim();
        base = base.replaceAll("\\.[A-Za-z0-9]{1,5}$", "");
        if (base.isBlank()) {
            base = "file";
        }
        String extension = switch (type) {
            case "application/pdf" -> ".pdf";
            case "image/png" -> ".png";
            case "image/jpeg" -> ".jpg";
            default -> ".txt";
        };
        return (base.length() > 80 ? base.substring(0, 80) : base) + extension;
    }

    private static String clean(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    private static String label(TicketStatus s) {
        return word(s);
    }

    private static String word(Enum<?> value) {
        return value.name().toLowerCase(Locale.ROOT).replace('_', ' ');
    }

    private User findUser(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Ticket not found with id " + id);
    }

    private <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
        try {
            return Enum.valueOf(type, value.trim().toUpperCase(Locale.ROOT).replace(' ', '_'));
        } catch (IllegalArgumentException ex) {
            throw new FieldValidationException(field, "Unknown " + field + " '" + value + "'");
        }
    }
}
