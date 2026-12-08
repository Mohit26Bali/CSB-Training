package com.hackathon.event.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.event.dto.RegistrationRequest;
import com.hackathon.event.dto.RegistrationResponse;
import com.hackathon.event.entity.Event;
import com.hackathon.event.entity.EventStatus;
import com.hackathon.event.entity.Registration;
import com.hackathon.event.entity.RegistrationStatus;
import com.hackathon.event.entity.User;
import com.hackathon.event.exception.BusinessRuleException;
import com.hackathon.event.exception.ConflictException;
import com.hackathon.event.exception.FieldValidationException;
import com.hackathon.event.exception.ForbiddenActionException;
import com.hackathon.event.exception.ResourceNotFoundException;
import com.hackathon.event.repo.EventRepository;
import com.hackathon.event.repo.RegistrationRepository;
import com.hackathon.event.repo.UserRepository;

/**
 * Registrations, capacity and the waitlist. Every change to an event's seats first locks that event's row
 * (under READ_COMMITTED), so two people can never take the last seat. Registering also locks the employee's row (after the event's),
 * so two registrations by one person are checked for a clash one at a time.
 */
@Service
public class RegistrationService {

    /** How long an employee keeps seeing a registration that an organiser ended (event cancelled, or they were removed). */
    static final int ORGANISER_NOTICE_DAYS = 30;

    private final RegistrationRepository registrations;
    private final EventRepository events;
    private final UserRepository users;
    private final Clock clock;

    public RegistrationService(RegistrationRepository registrations, EventRepository events, UserRepository users, Clock clock) {
        this.registrations = registrations;
        this.events = events;
        this.users = users;
        this.clock = clock;
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RegistrationResponse register(String username, RegistrationRequest request) {
        Event event = events.findByIdForUpdate(request.eventId())
                .orElseThrow(() -> new FieldValidationException("eventId", "That event does not exist"));
        User user = users.findByUsernameForUpdate(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
        LocalDateTime now = now();
        if (event.getStatus() != EventStatus.PUBLISHED) {
            throw new BusinessRuleException("'" + event.getTitle() + "' is not open for registration");
        }
        if (event.hasStarted(now)) {
            throw new BusinessRuleException("'" + event.getTitle() + "' has already started, so registration is closed");
        }
        Registration existing = registrations.findByEventAndUser(event, user).orElse(null);
        if (existing != null && existing.isActive()) {
            throw duplicate(event, existing);
        }
        if (!Boolean.TRUE.equals(request.allowOverlap())) {
            List<Registration> clashes = registrations.overlapping(user, RegistrationStatus.ACTIVE, event.getId(), event.getStartsAt(), event.getEndsAt());
            if (!clashes.isEmpty()) {
                Event other = clashes.get(0).getEvent();
                throw new ConflictException("'" + event.getTitle() + "' overlaps '" + other.getTitle() + "', which you already hold a "
                        + (clashes.get(0).getStatus() == RegistrationStatus.CONFIRMED ? "seat" : "waitlist place") + " for. Confirm to register for both.");
            }
        }
        boolean full = registrations.countByEventAndStatus(event, RegistrationStatus.CONFIRMED) >= event.getCapacity();
        if (full && !Boolean.TRUE.equals(request.joinWaitlist())) {
            throw new ConflictException("'" + event.getTitle() + "' is full. You can join the waitlist instead.");
        }
        RegistrationStatus status = full ? RegistrationStatus.WAITLISTED : RegistrationStatus.CONFIRMED;
        try {
            Registration saved;
            if (existing != null) { // was cancelled earlier: re-activate the same row
                existing.reactivate(status, now);
                saved = registrations.saveAndFlush(existing);
            } else {
                saved = registrations.saveAndFlush(new Registration(event, user, status, now));
            }
            return RegistrationResponse.from(saved, status == RegistrationStatus.WAITLISTED
                    ? (int) registrations.countWaitlistAhead(event, saved.getRegisteredAt(), saved.getId()) + 1 : null);
        } catch (DataIntegrityViolationException ex) { // the same person registered at the same moment
            throw new ConflictException("You are already registered for '" + event.getTitle() + "'");
        }
    }

    /** Cancels the caller's own registration; if a seat was freed the first person on the waitlist gets it. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RegistrationResponse cancel(String username, Long registrationId) {
        return cancel(username, registrationId, null);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RegistrationResponse cancel(String username, Long registrationId, String reason) {
        RegistrationRepository.Peek peek = registrations.peek(registrationId)
                .orElseThrow(() -> new ResourceNotFoundException("Registration not found with id " + registrationId));
        if (!peek.getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only cancel your own registration");
        }
        Event event = events.findByIdForUpdate(peek.getEventId()).orElseThrow();
        Registration registration = registrations.findById(registrationId).orElseThrow();
        if (!registration.isActive()) {
            throw new ConflictException("This registration is already cancelled");
        }
        LocalDateTime now = now();
        if (event.hasStarted(now)) {
            throw new BusinessRuleException("'" + event.getTitle() + "' has already started, so you can no longer cancel");
        }
        end(registration, event, username, clean(reason), now);
        return RegistrationResponse.from(registration, null);
    }

    /** An admin removes one person from an event, with a reason they will see. A freed seat goes to the first person waiting. */
    @PreAuthorize("hasRole('EVENT_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RegistrationResponse remove(Long registrationId, String admin, String reason) {
        RegistrationRepository.Peek peek = registrations.peek(registrationId)
                .orElseThrow(() -> new ResourceNotFoundException("Registration not found with id " + registrationId));
        Event event = events.findByIdForUpdate(peek.getEventId()).orElseThrow();
        Registration registration = registrations.findById(registrationId).orElseThrow();
        if (!registration.isActive()) {
            throw new ConflictException("This registration is already cancelled");
        }
        LocalDateTime now = now();
        if (event.hasStarted(now)) {
            throw new BusinessRuleException("'" + event.getTitle() + "' has already started, so nobody can be removed");
        }
        end(registration, event, admin, clean(reason), now);
        return RegistrationResponse.from(registration, null);
    }

    private void end(Registration registration, Event event, String by, String reason, LocalDateTime now) {
        boolean freedSeat = registration.getStatus() == RegistrationStatus.CONFIRMED;
        registration.cancel(by, reason, now);
        registrations.flush();
        if (freedSeat) {
            promoteWaitlist(event, now);
        }
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<RegistrationResponse> mine(String username) {
        return mine(username, null, null, null);
    }

    /**
     * The caller's registrations by event start: live ones, plus those an organiser ended in the last 30 days (a cancelled event, or
     * a removal) with the reason. scope is ALL (default), UPCOMING or PAST. page (from 0) and size (1 to 100) are optional.
     */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<RegistrationResponse> mine(String username, String scope, Integer page, Integer size) {
        User user = users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
        LocalDateTime now = now();
        List<Long> ids = registrations.mineIds(user, username, RegistrationStatus.ACTIVE, now.minusDays(ORGANISER_NOTICE_DAYS),
                parseScope(scope), now, Paging.of(page, size));
        List<Registration> rows = inOrder(ids);
        Map<Long, Integer> places = waitlistPlaces(rows.stream().filter(r -> r.getStatus() == RegistrationStatus.WAITLISTED)
                .map(r -> r.getEvent().getId()).distinct().toList());
        return rows.stream().map(r -> RegistrationResponse.from(r, places.get(r.getId()))).collect(Collectors.toList());
    }

    /** Fills free seats from the waitlist, oldest first. Callers must already hold the event's row lock. */
    void promoteWaitlist(Event event) {
        promoteWaitlist(event, now());
    }

    void promoteWaitlist(Event event, LocalDateTime now) {
        long confirmed = registrations.countByEventAndStatus(event, RegistrationStatus.CONFIRMED);
        while (confirmed < event.getCapacity()) {
            Registration next = registrations
                    .findFirstByEventAndStatusOrderByRegisteredAtAscIdAsc(event, RegistrationStatus.WAITLISTED).orElse(null);
            if (next == null) {
                return;
            }
            next.promote(now);
            registrations.saveAndFlush(next);
            confirmed++;
        }
    }

    // ---------- helpers ----------

    LocalDateTime now() {
        // the database keeps microseconds, so a time read back must equal the one we hold
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    static String clean(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    private static String parseScope(String scope) {
        if (scope == null || scope.isBlank()) {
            return "ALL";
        }
        String value = scope.trim().toUpperCase(Locale.ROOT);
        if (!List.of("ALL", "UPCOMING", "PAST").contains(value)) {
            throw new FieldValidationException("scope", "Choose one of: all, upcoming, past");
        }
        return value;
    }

    private ConflictException duplicate(Event event, Registration existing) {
        return new ConflictException("You are already " + (existing.getStatus() == RegistrationStatus.CONFIRMED
                ? "registered for" : "on the waitlist for") + " '" + event.getTitle() + "'");
    }

    List<Registration> inOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Registration> byId = registrations.findByIdIn(ids).stream().collect(Collectors.toMap(Registration::getId, r -> r));
        return ids.stream().map(byId::get).collect(Collectors.toList());
    }

    /** Registration id -> 1-based place on its event's waitlist, for the waitlists of these events. */
    Map<Long, Integer> waitlistPlaces(List<Long> eventIds) {
        Map<Long, Integer> places = new HashMap<>();
        if (eventIds.isEmpty()) {
            return places;
        }
        Map<Long, Integer> counter = new HashMap<>();
        for (Object[] row : registrations.waitlistRows(eventIds)) {
            int place = counter.merge((Long) row[0], 1, Integer::sum);
            places.put((Long) row[1], place);
        }
        return places;
    }
}
