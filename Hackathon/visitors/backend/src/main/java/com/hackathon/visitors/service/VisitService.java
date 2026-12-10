package com.hackathon.visitors.service;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.visitors.dto.DailyStats;
import com.hackathon.visitors.dto.EventResponse;
import com.hackathon.visitors.dto.GateRequests;
import com.hackathon.visitors.dto.HostOption;
import com.hackathon.visitors.dto.MySummary;
import com.hackathon.visitors.dto.VisitDetail;
import com.hackathon.visitors.dto.DayCount;
import com.hackathon.visitors.dto.HostCount;
import com.hackathon.visitors.dto.VisitResponse;
import com.hackathon.visitors.dto.VisitorRequest;
import com.hackathon.visitors.entity.EventType;
import com.hackathon.visitors.entity.IdType;
import com.hackathon.visitors.entity.Role;
import com.hackathon.visitors.entity.User;
import com.hackathon.visitors.entity.VisitEvent;
import com.hackathon.visitors.entity.Visit;
import com.hackathon.visitors.entity.VisitStatus;
import com.hackathon.visitors.exception.BusinessRuleException;
import com.hackathon.visitors.exception.ConflictException;
import com.hackathon.visitors.exception.FieldValidationException;
import com.hackathon.visitors.exception.ForbiddenActionException;
import com.hackathon.visitors.exception.InvalidStatusException;
import com.hackathon.visitors.exception.ResourceNotFoundException;
import com.hackathon.visitors.repo.UserRepository;
import com.hackathon.visitors.repo.VisitEventRepository;
import com.hackathon.visitors.repo.VisitRepository;

/**
 * Invitations by employees and the gate work done by security. Every change to a visit first takes its row lock (under
 * READ_COMMITTED), so two guards cannot check the same visitor in twice, and a visitor cannot be checked out before check-in.
 */
@Service
public class VisitService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final VisitRepository visits;
    private final UserRepository users;
    private final VisitEventRepository events;
    private final Clock clock;
    private final int maxDaysAhead;
    private final int undoMinutes;

    public VisitService(VisitRepository visits, UserRepository users, VisitEventRepository events, Clock clock,
                        @Value("${app.visit.max-days-ahead:90}") int maxDaysAhead, @Value("${app.visit.undo-minutes:10}") int undoMinutes) {
        this.visits = visits;
        this.users = users;
        this.events = events;
        this.clock = clock;
        this.maxDaysAhead = maxDaysAhead;
        this.undoMinutes = undoMinutes;
    }

    // ---------- employee ----------

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VisitResponse invite(String username, VisitorRequest request) {
        User host = users.findByUsernameForUpdate(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
        String phone = checked(request);
        if (alreadyInvited(host, phone, request.expectedDate(), null)) {
            throw duplicate(request);
        }
        Visit visit = create(new Visit(newPassCode(), request.visitorName().trim(), phone, blankToNull(request.company()),
                request.purpose().trim(), request.expectedDate(), request.expectedTime(), host));
        log(visit, EventType.INVITED, null);
        return mineView(visit);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<VisitResponse> mine(String username, VisitStatus status, String search, String when, Integer page, Integer size) {
        User host = findUser(username);
        LocalDateTime now = now();
        return visits.mine(host.getId(), status, Paging.like(search), phoneLike(search), tab(when), now.toLocalDate(), Paging.of(page, size))
                .stream().map(v -> VisitResponse.from(v, now)).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    public List<VisitResponse> mine(String username, VisitStatus status, String search) {
        return mine(username, status, search, null, null, null);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public MySummary mySummary(String username) {
        User host = findUser(username);
        LocalDate today = now().toLocalDate();
        Long id = host.getId();
        return new MySummary(visits.countMine(id, null, null, null, "UPCOMING", today), visits.countMine(id, null, null, null, "TODAY", today),
                visits.countMine(id, null, null, null, "HISTORY", today), visits.countMine(id, null, null, null, null, today),
                visits.findByHostAndStatusOrderByCheckedInAtDesc(host, VisitStatus.CHECKED_IN).size());
    }

    /** The host's visitors who are in the building now. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<VisitResponse> arrivals(String username) {
        LocalDateTime now = now();
        return visits.findByHostAndStatusOrderByCheckedInAtDesc(findUser(username), VisitStatus.CHECKED_IN).stream()
                .map(v -> VisitResponse.from(v, now)).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public VisitDetail myVisit(Long id, String username) {
        Visit visit = visits.findWithHostById(id).filter(v -> v.getHost().getUsername().equals(username)).orElseThrow(() -> notFound(id));
        return new VisitDetail(mineView(visit), history(visit));
    }

    /** Changes the details of an invitation that has not been used yet. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VisitResponse update(Long id, String username, VisitorRequest request) {
        Visit visit = ownedExpected(id, username, "change");
        String phone = checked(request);
        boolean changedIdentity = !visit.getPhone().equals(phone) || !visit.getExpectedDate().equals(request.expectedDate());
        if (changedIdentity && alreadyInvited(visit.getHost(), phone, request.expectedDate(), visit.getId())) {
            throw duplicate(request);
        }
        List<String> changes = new ArrayList<>();
        if (!visit.getVisitorName().equals(request.visitorName().trim())) {
            changes.add("name " + visit.getVisitorName() + " → " + request.visitorName().trim());
        }
        if (!visit.getPhone().equals(phone)) {
            changes.add("phone " + visit.getPhone() + " → " + phone);
        }
        if (!visit.getExpectedDate().equals(request.expectedDate())) {
            changes.add("date " + visit.getExpectedDate() + " → " + request.expectedDate());
        }
        visit.update(request.visitorName().trim(), phone, blankToNull(request.company()), request.purpose().trim(),
                request.expectedDate(), request.expectedTime());
        log(visit, EventType.CHANGED, changes.isEmpty() ? null : String.join("; ", changes));
        return mineView(visit);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VisitResponse cancel(Long id, String username) {
        Visit visit = ownedExpected(id, username, "cancel");
        visit.cancel();
        log(visit, EventType.CANCELLED, null);
        return mineView(visit);
    }

    // ---------- security ----------

    /**
     * The gate list. With a date it shows that day (default: today); with a search and no date it looks across all days, so a
     * visitor can be found by name, phone or pass code. Visitors inside come first, then those still expected, by expected time.
     */
    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(readOnly = true)
    public List<VisitResponse> gateList(LocalDate date, VisitStatus status, String search, Integer page, Integer size) {
        LocalDateTime now = now();
        String term = Paging.like(search);
        LocalDate day = date != null ? date : term != null ? null : now.toLocalDate();
        List<Visit> found = day != null
                ? visits.gate(day, status, term, phoneLike(search), Paging.of(page, size))
                : visits.gateAllDays(null, status, term, phoneLike(search), Paging.of(page, size));
        return found.stream().map(v -> VisitResponse.from(v, now, true)).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    public List<VisitResponse> gateList(LocalDate date, VisitStatus status, String search) {
        return gateList(date, status, search, null, null);
    }

    /** Visitors who came in on an earlier day and were never checked out. */
    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(readOnly = true)
    public List<VisitResponse> overstays() {
        LocalDateTime now = now();
        return visits.insideSince(now.toLocalDate().atStartOfDay()).stream().map(v -> VisitResponse.from(v, now, true)).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(readOnly = true)
    public VisitResponse byPass(String passCode) {
        String code = passCode.trim().toUpperCase(Locale.ROOT);
        return visits.findWithHostByPassCode(code).map(this::gateView)
                .orElseThrow(() -> new ResourceNotFoundException("No visitor has the pass " + code));
    }

    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(readOnly = true)
    public VisitDetail anyVisit(Long id) {
        Visit visit = visits.findWithHostById(id).orElseThrow(() -> notFound(id));
        return new VisitDetail(gateView(visit), history(visit));
    }

    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(readOnly = true)
    public List<HostOption> hosts(String search) {
        return users.employees(Paging.like(search), Paging.of(0, 20)).stream()
                .map(u -> new HostOption(u.getUsername(), u.getFullname())).collect(Collectors.toList());
    }

    /** Someone who arrived without an invitation: recorded against the person they came to see, and let in at once. */
    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VisitResponse walkIn(GateRequests.WalkIn request, String guard) {
        User host = users.findByUsernameForUpdate(request.hostUsername())
                .filter(u -> u.getRole() == Role.EMPLOYEE)
                .orElseThrow(() -> new FieldValidationException("hostUsername", "Choose an employee"));
        String phone = cleanPhone(request.phone());
        LocalDateTime now = now();
        if (alreadyInvited(host, phone, now.toLocalDate(), null)) {
            throw new ConflictException(host.getFullname() + " already has an invitation for this number today. Check that one in instead");
        }
        checkIdentity(request.idType(), request.idLast4());
        Visit visit = new Visit(newPassCode(), request.visitorName().trim(), phone, blankToNull(request.company()),
                request.purpose().trim(), now.toLocalDate(), now.toLocalTime().withSecond(0).withNano(0), host);
        visit.markWalkIn();
        visit.checkIn(guard, now);
        visit.identify(request.idType(), upper(request.idLast4()));
        create(visit);
        log(visit, EventType.WALK_IN, "Arrived without an invitation");
        return gateView(visit);
    }

    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VisitResponse checkIn(Long id, String guard, IdType idType, String idLast4) {
        Visit visit = lock(id);
        requireExpectedToday(visit);
        checkIdentity(idType, idLast4);
        visit.checkIn(guard, now());
        visit.identify(idType, upper(idLast4));
        log(visit, EventType.CHECKED_IN, null);
        return gateView(visit);
    }

    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VisitResponse checkIn(Long id, String guard) {
        return checkIn(id, guard, null, null);
    }

    /** A visit left open since an earlier day needs a note saying what happened. */
    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VisitResponse checkOut(Long id, String guard, String note) {
        Visit visit = lock(id);
        switch (visit.getStatus()) {
            case EXPECTED -> throw new InvalidStatusException(visit.getVisitorName() + " has not been checked in yet, so cannot be checked out");
            case CHECKED_OUT -> throw new InvalidStatusException(visit.getVisitorName() + " has already left");
            case CANCELLED -> throw new InvalidStatusException("This invitation was cancelled");
            case REFUSED -> throw new InvalidStatusException(visit.getVisitorName() + " was not let in");
            default -> { }
        }
        LocalDateTime now = now();
        String why = blankToNull(note);
        if (why == null && visit.getCheckedInAt().toLocalDate().isBefore(now.toLocalDate())) {
            throw new FieldValidationException("note", "They came in on an earlier day. Say what happened");
        }
        visit.checkOut(guard, now);
        visit.setCloseReason(why);
        log(visit, EventType.CHECKED_OUT, why);
        return gateView(visit);
    }

    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VisitResponse checkOut(Long id, String guard) {
        return checkOut(id, guard, null);
    }

    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VisitResponse refuse(Long id, String reason) {
        String why = blankToNull(reason);
        if (why == null) {
            throw new FieldValidationException("reason", "Say why entry is refused");
        }
        Visit visit = lock(id);
        requireExpectedToday(visit);
        visit.refuse(why);
        log(visit, EventType.REFUSED, why);
        return gateView(visit);
    }

    /** Takes back a check-in made by mistake, within a few minutes of it. A walk-in has no invitation to return to, so it is cancelled. */
    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VisitResponse undoCheckIn(Long id) {
        Visit visit = lock(id);
        if (visit.getStatus() != VisitStatus.CHECKED_IN) {
            throw new InvalidStatusException("Only someone who is inside can have their check-in undone");
        }
        if (visit.getCheckedInAt().plusMinutes(undoMinutes).isBefore(now())) {
            throw new InvalidStatusException("A check-in can only be undone within " + undoMinutes + " minutes. Check them out instead");
        }
        visit.undoCheckIn();
        if (visit.isWalkIn()) {
            visit.cancel();
        }
        log(visit, EventType.UNDONE, "Check-in undone");
        return gateView(visit);
    }

    @PreAuthorize("hasRole('SECURITY_ADMIN')")
    @Transactional(readOnly = true)
    public DailyStats stats() {
        LocalDate today = now().toLocalDate();
        Map<LocalDate, Map<VisitStatus, long[]>> days = new HashMap<>();
        for (Object[] row : visits.countsByDay(today.minusDays(6), today.plusDays(7))) {
            days.computeIfAbsent((LocalDate) row[0], d -> new EnumMap<>(VisitStatus.class))
                    .put((VisitStatus) row[1], new long[] { ((Number) row[2]).longValue(), ((Number) row[3]).longValue() });
        }
        Map<VisitStatus, long[]> now = days.getOrDefault(today, Map.of());
        List<DayCount> week = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate day = today.minusDays(i);
            long expected = 0;
            long arrived = 0;
            for (Map.Entry<VisitStatus, long[]> e : days.getOrDefault(day, Map.of()).entrySet()) {
                if (e.getKey() != VisitStatus.CANCELLED) {
                    expected += e.getValue()[0];
                    arrived += e.getValue()[1];
                }
            }
            week.add(new DayCount(day, expected, arrived));
        }
        long upcoming = 0;
        for (int i = 1; i <= 7; i++) {
            upcoming += count(days.getOrDefault(today.plusDays(i), Map.of()), VisitStatus.EXPECTED);
        }
        double minutes = visits.finishedTimes().stream()
                .mapToLong(r -> Duration.between((LocalDateTime) r[0], (LocalDateTime) r[1]).toMinutes()).average().orElse(0);
        List<HostCount> hosts = visits.hostsOn(today, Paging.of(0, 5)).stream()
                .map(r -> new HostCount((String) r[0], ((Number) r[1]).longValue())).collect(Collectors.toList());
        return new DailyStats(today, week.get(6).expected(), count(now, VisitStatus.EXPECTED), visits.countByStatus(VisitStatus.CHECKED_IN),
                count(now, VisitStatus.CHECKED_OUT), count(now, VisitStatus.CANCELLED), upcoming,
                count(days.getOrDefault(today.minusDays(1), Map.of()), VisitStatus.EXPECTED),
                Math.round(minutes * 10) / 10.0, week, hosts, visits.insideSince(today.atStartOfDay()).size(), count(now, VisitStatus.REFUSED));
    }

    // ---------- helpers ----------

    private static long count(Map<VisitStatus, long[]> day, VisitStatus status) {
        long[] c = day.get(status);
        return c == null ? 0 : c[0];
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    private VisitResponse mineView(Visit visit) {
        return VisitResponse.from(visit, now());
    }

    private VisitResponse gateView(Visit visit) {
        return VisitResponse.from(visit, now(), true);
    }

    private List<EventResponse> history(Visit visit) {
        return events.findByVisitIdOrderByAtAscIdAsc(visit.getId()).stream().map(EventResponse::from).collect(Collectors.toList());
    }

    private Visit create(Visit visit) {
        visit.setCreatedAt(now());
        try {
            return visits.saveAndFlush(visit);
        } catch (DataIntegrityViolationException ex) { // the pass code collided: practically impossible, but never a 500
            throw new ConflictException("Could not create the pass, please try again");
        }
    }

    private void log(Visit visit, EventType type, String note) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        events.save(new VisitEvent(visit, type, findUser(username).getFullname(), note, now()));
    }

    private User findUser(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private Visit lock(Long id) {
        return visits.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
    }

    private void requireExpectedToday(Visit visit) {
        switch (visit.getStatus()) {
            case CHECKED_IN -> throw new InvalidStatusException(visit.getVisitorName() + " is already inside");
            case CHECKED_OUT -> throw new InvalidStatusException(visit.getVisitorName() + " has already left");
            case CANCELLED -> throw new InvalidStatusException("This invitation was cancelled by " + visit.getHost().getFullname());
            case REFUSED -> throw new InvalidStatusException(visit.getVisitorName() + " has already been refused entry");
            default -> { }
        }
        LocalDate today = now().toLocalDate();
        if (visit.getExpectedDate().isAfter(today)) {
            throw new BusinessRuleException(visit.getVisitorName() + " is expected on " + visit.getExpectedDate() + ", not today");
        }
        if (visit.getExpectedDate().isBefore(today)) {
            throw new BusinessRuleException("This invitation was for " + visit.getExpectedDate() + ". Ask " + visit.getHost().getFullname() + " to send a new one.");
        }
    }

    private static void checkIdentity(IdType type, String last4) {
        boolean given = last4 != null && !last4.isBlank();
        if (type != null && !given) {
            throw new FieldValidationException("idLast4", "Enter the last 4 characters of the ID");
        }
        if (type == null && given) {
            throw new FieldValidationException("idType", "Choose the kind of ID");
        }
    }

    private Visit ownedExpected(Long id, String username, String verb) {
        Visit visit = lock(id);
        if (!visit.getHost().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only " + verb + " your own invitations");
        }
        if (visit.getStatus() != VisitStatus.EXPECTED) {
            throw new InvalidStatusException("Only an invitation that has not been used can be changed; this one is "
                    + visit.getStatus().name().toLowerCase(Locale.ROOT).replace('_', ' '));
        }
        return visit;
    }

    /** Validates the request's date and phone; returns the cleaned phone number. */
    private String checked(VisitorRequest request) {
        LocalDate today = now().toLocalDate();
        if (request.expectedDate().isBefore(today)) {
            throw new FieldValidationException("expectedDate", "The expected date cannot be in the past");
        }
        if (request.expectedDate().isAfter(today.plusDays(maxDaysAhead))) {
            throw new FieldValidationException("expectedDate", "A visit can be booked at most " + maxDaysAhead + " days ahead");
        }
        return cleanPhone(request.phone());
    }

    private static String cleanPhone(String value) {
        String phone = value.replaceAll("[\\s()-]", "");
        if (!phone.matches("[+]?[0-9]{7,15}")) {
            throw new FieldValidationException("phone", "Enter a valid phone number");
        }
        return phone;
    }

    /** Digits only; a 10-digit number is the same as that number with the Indian code in front. */
    private static String comparable(String phone) {
        String digits = phone.replace("+", "");
        return digits.length() == 10 ? "91" + digits : digits;
    }

    /** True if this host already has a live invitation for the same number that day. +91 98450 11201 and 9845011201 are the same number. */
    private boolean alreadyInvited(User host, String phone, LocalDate date, Long ignoreId) {
        String wanted = comparable(phone);
        return visits.findByHostAndExpectedDateAndStatusNot(host, date, VisitStatus.CANCELLED).stream()
                .filter(v -> !v.getId().equals(ignoreId))
                .anyMatch(v -> comparable(v.getPhone()).equals(wanted));
    }

    private ConflictException duplicate(VisitorRequest request) {
        return new ConflictException("You have already invited this phone number for " + request.expectedDate());
    }

    private String newPassCode() {
        String code;
        do {
            code = "VP-" + (100000 + RANDOM.nextInt(900000));
        } while (visits.existsByPassCode(code));
        return code;
    }

    private static String tab(String when) {
        if (when == null || when.isBlank() || when.equalsIgnoreCase("ALL")) {
            return null;
        }
        String value = when.trim().toUpperCase(Locale.ROOT);
        if (!List.of("UPCOMING", "TODAY", "HISTORY").contains(value)) {
            throw new FieldValidationException("when", "Use upcoming, today, history or all");
        }
        return value;
    }

    /** Phone numbers are searched only when what was typed looks like one, so "Room 12" does not match every number with 12 in it. */
    private static String phoneLike(String search) {
        if (search == null || !search.matches("[0-9+() -]*[0-9][0-9+() -]*")) {
            return null;
        }
        return "%" + search.replaceAll("[^0-9+]", "") + "%";
    }

    private static String upper(String text) {
        return text == null || text.isBlank() ? null : text.toUpperCase(Locale.ROOT);
    }

    private static String blankToNull(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    private ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Visit not found with id " + id);
    }
}
