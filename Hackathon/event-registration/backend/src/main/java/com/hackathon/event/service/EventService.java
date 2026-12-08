package com.hackathon.event.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.event.dto.EventDashboard;
import com.hackathon.event.dto.EventRequest;
import com.hackathon.event.dto.EventResponse;
import com.hackathon.event.dto.EventStats;
import com.hackathon.event.dto.RegistrationResponse;
import com.hackathon.event.entity.Event;
import com.hackathon.event.entity.EventStatus;
import com.hackathon.event.entity.Registration;
import com.hackathon.event.entity.RegistrationStatus;
import com.hackathon.event.exception.BusinessRuleException;
import com.hackathon.event.exception.FieldValidationException;
import com.hackathon.event.exception.InvalidStatusException;
import com.hackathon.event.exception.ResourceNotFoundException;
import com.hackathon.event.repo.EventRepository;
import com.hackathon.event.repo.RegistrationRepository;

@Service
public class EventService {

    public static final List<String> CATEGORIES = List.of("Tech Talk", "Workshop", "Sports", "Cultural", "Wellness",
            "Town Hall", "Social");

    private final EventRepository events;
    private final RegistrationRepository registrations;
    private final RegistrationService registrationService;
    private final Clock clock;

    public EventService(EventRepository events, RegistrationRepository registrations, RegistrationService registrationService, Clock clock) {
        this.events = events;
        this.registrations = registrations;
        this.registrationService = registrationService;
        this.clock = clock;
    }

    // ---------- employees (and anyone signed in) ----------

    /** Published events that have not started yet, with seat counts, the caller's own registration and any clash. */
    @Transactional(readOnly = true)
    public List<EventResponse> upcoming(String username, String search, String category) {
        return upcoming(username, search, category, null, null);
    }

    /** page (from 0) and size (1 to 100) are optional; without them every match is returned. */
    @Transactional(readOnly = true)
    public List<EventResponse> upcoming(String username, String search, String category, Integer page, Integer size) {
        LocalDateTime now = now();
        String wanted = category == null || category.isBlank() ? null : category.trim().toLowerCase(Locale.ROOT);
        List<Event> matching = inOrder(events.upcomingIds(now, wanted, Paging.like(search), Paging.of(page, size)));
        return toResponses(matching, username, now);
    }

    public List<String> categories() {
        return CATEGORIES;
    }

    // ---------- admin ----------

    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(readOnly = true)
    public List<EventResponse> listAll(EventStatus status) {
        return listAll(status, null, null, null);
    }

    /** Latest start first. search matches the title or venue. page (from 0) and size (1 to 100) are optional. */
    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(readOnly = true)
    public List<EventResponse> listAll(EventStatus status, String search, Integer page, Integer size) {
        return toResponses(inOrder(events.adminIds(status, Paging.like(search), Paging.of(page, size))), null, now());
    }

    /** One event with its seat counts. */
    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(readOnly = true)
    public EventResponse get(Long id) {
        Event event = events.findById(id).orElseThrow(() -> new ResourceNotFoundException("Event not found with id " + id));
        return toResponses(List.of(event), null, now()).get(0);
    }

    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional
    public EventResponse create(EventRequest request, String admin) {
        validate(request);
        LocalDateTime now = now();
        if (!request.startsAt().isAfter(now)) {
            throw new FieldValidationException("startsAt", "A new event must start in the future");
        }
        Event event = events.save(new Event(request.title().trim(), request.category(), request.venue().trim(),
                request.description().trim(), request.startsAt(), request.endsAt(), request.capacity(), admin, now));
        return EventResponse.from(event, 0, 0, null, null, now);
    }

    /**
     * Edits an event. When the start, end or venue of a published event that already has registrations changes, the event remembers
     * where and when it used to be, so the people registered can be told.
     */
    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EventResponse update(Long id, EventRequest request) {
        validate(request);
        Event event = lock(id);
        LocalDateTime now = now();
        if (event.getStatus() == EventStatus.CANCELLED) {
            throw new InvalidStatusException("A cancelled event cannot be edited");
        }
        if (event.hasStarted(now)) {
            throw new BusinessRuleException("This event has already started and can no longer be edited");
        }
        if (!request.startsAt().isAfter(now)) {
            throw new FieldValidationException("startsAt", "The event must start in the future");
        }
        long confirmed = registrations.countByEventAndStatus(event, RegistrationStatus.CONFIRMED);
        if (request.capacity() < confirmed) {
            throw new FieldValidationException("capacity", confirmed + " people are already confirmed, so the capacity cannot be below " + confirmed);
        }
        LocalDateTime formerStart = event.getStartsAt();
        LocalDateTime formerEnd = event.getEndsAt();
        String formerVenue = event.getVenue();
        String venue = request.venue().trim();
        boolean moved = !formerStart.equals(request.startsAt()) || !formerEnd.equals(request.endsAt()) || !formerVenue.equals(venue);
        event.update(request.title().trim(), request.category(), venue, request.description().trim(),
                request.startsAt(), request.endsAt(), request.capacity());
        if (moved && event.getStatus() == EventStatus.PUBLISHED && hasPeople(event)) {
            event.markMoved(formerStart, formerVenue, now);
        }
        registrationService.promoteWaitlist(event, now); // a bigger capacity frees seats for people waiting
        return toResponses(List.of(event), null, now).get(0);
    }

    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EventResponse publish(Long id) {
        Event event = lock(id);
        if (event.getStatus() != EventStatus.DRAFT) {
            throw new InvalidStatusException("Only a draft can be published; this event is " + event.getStatus().name().toLowerCase(Locale.ROOT));
        }
        LocalDateTime now = now();
        if (event.hasStarted(now)) {
            throw new BusinessRuleException("This event's start time has passed, so it cannot be published");
        }
        event.publish();
        return toResponses(List.of(event), null, now).get(0);
    }

    /** Cancels the event and every live registration on it. */
    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EventResponse cancel(Long id) {
        return cancel(id, "organiser", null);
    }

    /**
     * Cancels the event and every live registration on it. The reason is kept on the event, and each person who had a seat or a
     * waitlist place keeps the registration (marked as ended by the organiser) so they can see what happened.
     */
    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EventResponse cancel(Long id, String admin, String reason) {
        Event event = lock(id);
        if (event.getStatus() == EventStatus.CANCELLED) {
            throw new InvalidStatusException("This event is already cancelled");
        }
        LocalDateTime now = now();
        if (event.hasStarted(now)) {
            throw new BusinessRuleException("This event has already started and cannot be cancelled");
        }
        String why = RegistrationService.clean(reason);
        event.cancel(why, now);
        registrations.findByEventAndStatusIn(event, RegistrationStatus.ACTIVE).forEach(r -> r.cancel(admin, why, now));
        return toResponses(List.of(event), null, now).get(0);
    }

    /** Confirmed participants first, then the waitlist in order. */
    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(readOnly = true)
    public List<RegistrationResponse> participants(Long id) {
        return participants(id, null, null, null);
    }

    /** search matches the participant's name or username. page (from 0) and size (1 to 100) are optional. */
    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(readOnly = true)
    public List<RegistrationResponse> participants(Long id, String search, Integer page, Integer size) {
        Event event = events.findById(id).orElseThrow(() -> new ResourceNotFoundException("Event not found with id " + id));
        List<Registration> rows = registrationService.inOrder(
                registrations.participantIds(event, RegistrationStatus.ACTIVE, Paging.like(search), Paging.of(page, size)));
        Map<Long, Integer> places = registrationService.waitlistPlaces(List.of(id));
        return rows.stream().map(r -> RegistrationResponse.from(r, places.get(r.getId()))).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(readOnly = true)
    public EventDashboard dashboard() {
        LocalDateTime now = now();
        List<Event> all = events.findAllByOrderByStartsAtDesc();
        Map<Long, Map<RegistrationStatus, Long>> counts = countsByEvent(registrations.countsAll(RegistrationStatus.ACTIVE));
        List<EventStats> stats = all.stream().map(e -> {
            long confirmed = counts.getOrDefault(e.getId(), Map.of()).getOrDefault(RegistrationStatus.CONFIRMED, 0L);
            long waitlisted = counts.getOrDefault(e.getId(), Map.of()).getOrDefault(RegistrationStatus.WAITLISTED, 0L);
            return new EventStats(e.getId(), e.getTitle(), e.getCategory(), e.getStartsAt(), e.getStatus().name(),
                    e.getCapacity(), confirmed, waitlisted, (int) Math.round(100.0 * confirmed / e.getCapacity()));
        }).collect(Collectors.toList());
        long upcoming = all.stream().filter(e -> e.getStatus() == EventStatus.PUBLISHED && !e.hasStarted(now)).count();
        long confirmedSeats = stats.stream().mapToLong(EventStats::confirmed).sum();
        long waitlisted = stats.stream().mapToLong(EventStats::waitlisted).sum();
        long full = stats.stream().filter(s -> s.status().equals("PUBLISHED") && s.startsAt().isAfter(now) && s.confirmed() >= s.capacity()).count();
        long drafts = all.stream().filter(e -> e.getStatus() == EventStatus.DRAFT && !e.hasStarted(now)).count();
        long thisWeek = all.stream().filter(e -> e.getStatus() == EventStatus.PUBLISHED && !e.hasStarted(now) && e.getStartsAt().isBefore(now.plusDays(7))).count();
        return new EventDashboard(all.size(), upcoming, confirmedSeats, waitlisted, stats, full, drafts, thisWeek);
    }

    // ---------- helpers ----------

    private LocalDateTime now() {
        // the database keeps microseconds, so a time read back must equal the one we hold
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    private Event lock(Long id) {
        return events.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Event not found with id " + id));
    }

    private boolean hasPeople(Event event) {
        return !registrations.findByEventAndStatusIn(event, RegistrationStatus.ACTIVE).isEmpty();
    }

    private void validate(EventRequest request) {
        if (CATEGORIES.stream().noneMatch(c -> c.equals(request.category()))) {
            throw new FieldValidationException("category", "Choose one of: " + String.join(", ", CATEGORIES));
        }
        if (!request.endsAt().isAfter(request.startsAt())) {
            throw new FieldValidationException("endsAt", "The event must end after it starts");
        }
    }

    private List<Event> inOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Event> byId = events.findByIdIn(ids).stream().collect(Collectors.toMap(Event::getId, e -> e));
        return ids.stream().map(byId::get).collect(Collectors.toList());
    }

    private static Map<Long, Map<RegistrationStatus, Long>> countsByEvent(List<Object[]> rows) {
        Map<Long, Map<RegistrationStatus, Long>> counts = new HashMap<>();
        for (Object[] row : rows) {
            counts.computeIfAbsent((Long) row[0], k -> new HashMap<>()).put((RegistrationStatus) row[1], (Long) row[2]);
        }
        return counts;
    }

    /** Seat counts come from one grouped query for these events only; the caller's own registrations and clashes from two small ones. */
    private List<EventResponse> toResponses(List<Event> list, String username, LocalDateTime now) {
        if (list.isEmpty()) {
            return List.of();
        }
        List<Long> ids = list.stream().map(Event::getId).toList();
        Map<Long, Map<RegistrationStatus, Long>> counts = countsByEvent(registrations.countsForEvents(ids, RegistrationStatus.ACTIVE));
        Map<Long, Registration> mine = username == null ? Map.of()
                : registrations.mineInEvents(username, ids, RegistrationStatus.ACTIVE).stream().collect(Collectors.toMap(r -> r.getEvent().getId(), r -> r));
        List<Registration> held = username == null ? List.of() : registrations.liveOfUser(username, RegistrationStatus.ACTIVE, now);
        return list.stream().map(e -> {
            Map<RegistrationStatus, Long> byStatus = counts.getOrDefault(e.getId(), Map.of());
            Registration own = mine.get(e.getId());
            List<String> clashes = own != null ? List.of() : held.stream().map(Registration::getEvent)
                    .filter(o -> !o.getId().equals(e.getId()) && o.getStartsAt().isBefore(e.getEndsAt()) && o.getEndsAt().isAfter(e.getStartsAt()))
                    .map(Event::getTitle).collect(Collectors.toList());
            return EventResponse.from(e, byStatus.getOrDefault(RegistrationStatus.CONFIRMED, 0L),
                    byStatus.getOrDefault(RegistrationStatus.WAITLISTED, 0L),
                    own == null ? null : own.getStatus().name(), own == null ? null : own.getId(), now, clashes);
        }).collect(Collectors.toList());
    }
}
