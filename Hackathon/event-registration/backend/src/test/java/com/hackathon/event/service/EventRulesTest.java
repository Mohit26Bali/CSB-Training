package com.hackathon.event.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.event.dto.EventDashboard;
import com.hackathon.event.dto.EventRequest;
import com.hackathon.event.dto.EventResponse;
import com.hackathon.event.dto.RegistrationRequest;
import com.hackathon.event.dto.RegistrationResponse;
import com.hackathon.event.entity.Event;
import com.hackathon.event.entity.EventStatus;
import com.hackathon.event.entity.Registration;
import com.hackathon.event.entity.RegistrationStatus;
import com.hackathon.event.entity.Role;
import com.hackathon.event.entity.User;
import com.hackathon.event.exception.BusinessRuleException;
import com.hackathon.event.exception.ConflictException;
import com.hackathon.event.exception.FieldValidationException;
import com.hackathon.event.repo.EventRepository;
import com.hackathon.event.repo.RegistrationRepository;
import com.hackathon.event.repo.UserRepository;

/** The rules added in the Event Registration hardening: clashes, what registrants are told, removals, history and paging. */
@SpringBootTest
@ActiveProfiles("test")
class EventRulesTest {

    @Autowired EventService eventService;
    @Autowired RegistrationService registrationService;
    @Autowired EventRepository events;
    @Autowired RegistrationRepository registrations;
    @Autowired UserRepository users;

    LocalDateTime day;

    @BeforeEach
    void setUp() {
        registrations.deleteAll();
        events.deleteAll();
        users.deleteAll();
        users.save(new User("admin", "x", "Admin", Role.EVENT_ADMIN));
        for (int i = 1; i <= 8; i++) {
            users.save(new User("emp" + i, "x", "Employee " + i, Role.EMPLOYEE));
        }
        day = LocalDateTime.now().plusDays(10).withHour(9).withMinute(0).withSecond(0).withNano(0);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    static void loginAs(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "x",
                AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    /** A published event on `day` plus the given hours, lasting `hours`. */
    Event event(String title, int capacity, int fromHour, int hours) {
        LocalDateTime start = day.withHour(fromHour);
        Event e = new Event(title, "Workshop", "Room 1", "Details about " + title, start, start.plusHours(hours), capacity, "admin");
        e.publish();
        return events.save(e);
    }

    RegistrationResponse register(String user, Event event) {
        return register(user, event, false, false);
    }

    RegistrationResponse register(String user, Event event, boolean waitlist, boolean overlap) {
        loginAs(user, Role.EMPLOYEE);
        return registrationService.register(user, new RegistrationRequest(event.getId(), waitlist, overlap));
    }

    // ---------- clashes ----------

    @Test
    void anOverlappingEventNeedsConfirmationAndNamesTheOtherOne() {
        Event morning = event("Morning Talk", 10, 9, 3); // 09:00 to 12:00
        Event noon = event("Noon Workshop", 10, 11, 2); // 11:00 to 13:00
        register("emp1", morning);
        ConflictException refused = assertThrows(ConflictException.class, () -> register("emp1", noon));
        assertTrue(refused.getMessage().contains("overlaps 'Morning Talk'"));
        assertEquals("CONFIRMED", register("emp1", noon, false, true).status());
        assertEquals(2, registrationService.mine("emp1").size());
    }

    @Test
    void backToBackEventsAndOtherPeoplesEventsDoNotClash() {
        Event first = event("First", 10, 9, 2); // 09:00 to 11:00
        Event second = event("Second", 10, 11, 2); // 11:00 to 13:00, starts the moment the first ends
        register("emp1", first);
        assertEquals("CONFIRMED", register("emp1", second).status());
        assertEquals("CONFIRMED", register("emp2", first).status());
    }

    @Test
    void aCancelledSeatOrACancelledEventNoLongerClashes() {
        Event a = event("A", 10, 9, 3);
        Event b = event("B", 10, 10, 3);
        RegistrationResponse seat = register("emp1", a);
        assertThrows(ConflictException.class, () -> register("emp1", b));
        loginAs("emp1", Role.EMPLOYEE);
        registrationService.cancel("emp1", seat.id());
        assertEquals("CONFIRMED", register("emp1", b).status());
        // now an event that was cancelled by the admin
        Event c = event("C", 10, 10, 2);
        loginAs("admin", Role.EVENT_ADMIN);
        eventService.cancel(c.getId(), "admin", "Venue flooded");
        Event d = event("D", 10, 10, 2);
        loginAs("emp1", Role.EMPLOYEE);
        assertThrows(ConflictException.class, () -> register("emp1", d)); // clashes with B, not with the cancelled C
        assertFalse(registrationService.mine("emp1").isEmpty());
    }

    @Test
    void theEventListMarksWhatClashesForTheCaller() {
        Event morning = event("Morning Talk", 10, 9, 3);
        Event noon = event("Noon Workshop", 10, 11, 2);
        Event evening = event("Evening Social", 10, 18, 2);
        register("emp1", morning);
        loginAs("emp1", Role.EMPLOYEE);
        List<EventResponse> list = eventService.upcoming("emp1", null, null);
        assertEquals(List.of("Morning Talk"), clashes(list, "Noon Workshop"));
        assertTrue(clashes(list, "Evening Social").isEmpty());
        assertTrue(clashes(list, "Morning Talk").isEmpty()); // an event the caller holds does not clash with itself
        loginAs("emp2", Role.EMPLOYEE);
        assertTrue(clashes(eventService.upcoming("emp2", null, null), "Noon Workshop").isEmpty());
        assertNotNull(evening);
        assertNotNull(noon);
    }

    private static List<String> clashes(List<EventResponse> list, String title) {
        return list.stream().filter(e -> e.title().equals(title)).findFirst().orElseThrow().clashesWith();
    }

    @Test
    void twoOverlappingRegistrationsAtOnceLetOnlyOneThrough() throws Exception {
        Event a = event("A", 10, 9, 3);
        Event b = event("B", 10, 10, 3);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Boolean> x = pool.submit(() -> tryRegister("emp1", a));
            Future<Boolean> y = pool.submit(() -> tryRegister("emp1", b));
            assertEquals(1, (x.get() ? 1 : 0) + (y.get() ? 1 : 0));
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, registrations.findByStatusIn(RegistrationStatus.ACTIVE).size());
    }

    private boolean tryRegister(String user, Event event) {
        try {
            register(user, event);
            return true;
        } catch (ConflictException ex) {
            return false;
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    // ---------- what registered people are told ----------

    @Test
    void cancellingAnEventKeepsEachRegistrationVisibleWithTheReason() {
        Event e = event("Offsite", 1, 9, 2);
        register("emp1", e);
        register("emp2", e, true, false); // waitlisted
        Event other = event("Other", 5, 14, 1);
        register("emp3", other);
        loginAs("admin", Role.EVENT_ADMIN);
        EventResponse cancelled = eventService.cancel(e.getId(), "admin", "  Venue flooded  ");
        assertEquals("CANCELLED", cancelled.status());
        assertEquals("Venue flooded", cancelled.cancelReason());
        loginAs("emp1", Role.EMPLOYEE);
        RegistrationResponse seen = registrationService.mine("emp1").get(0);
        assertEquals("CANCELLED", seen.status());
        assertTrue(seen.cancelledByOrganiser());
        assertEquals("Venue flooded", seen.eventCancelReason());
        assertEquals("admin", seen.cancelledBy());
        loginAs("emp2", Role.EMPLOYEE);
        assertTrue(registrationService.mine("emp2").get(0).cancelledByOrganiser()); // the waitlisted person too
        loginAs("emp3", Role.EMPLOYEE);
        assertFalse(registrationService.mine("emp3").get(0).cancelledByOrganiser());
    }

    @Test
    void anEmployeesOwnCancellationStaysOutOfTheirListAndNoticesFadeAfterThirtyDays() {
        Event e = event("Offsite", 5, 9, 2);
        RegistrationResponse seat = register("emp1", e);
        loginAs("emp1", Role.EMPLOYEE);
        registrationService.cancel("emp1", seat.id(), "Clashing meeting");
        assertTrue(registrationService.mine("emp1").isEmpty());
        register("emp2", e);
        loginAs("admin", Role.EVENT_ADMIN);
        eventService.cancel(e.getId(), "admin", "Cancelled");
        loginAs("emp2", Role.EMPLOYEE);
        assertEquals(1, registrationService.mine("emp2").size());
        Registration old = registrations.findById(registrationService.mine("emp2").get(0).id()).orElseThrow();
        old.cancel("admin", "Cancelled", LocalDateTime.now().minusDays(RegistrationService.ORGANISER_NOTICE_DAYS + 1));
        registrations.save(old);
        assertTrue(registrationService.mine("emp2").isEmpty());
    }

    @Test
    void movingAnEventWithRegistrationsRemembersWhereAndWhenItWas() {
        Event e = event("Offsite", 5, 9, 2);
        register("emp1", e);
        LocalDateTime original = e.getStartsAt();
        loginAs("admin", Role.EVENT_ADMIN);
        EventRequest moved = new EventRequest("Offsite", "Workshop", "Hall B", "Details", original.plusDays(3), original.plusDays(3).plusHours(2), 5);
        EventResponse after = eventService.update(e.getId(), moved);
        assertEquals(original, after.previousStartsAt());
        assertEquals("Room 1", after.previousVenue());
        assertNotNull(after.changedAt());
        // moved again: the first original is kept
        EventResponse again = eventService.update(e.getId(), new EventRequest("Offsite", "Workshop", "Hall C", "Details", original.plusDays(5), original.plusDays(5).plusHours(2), 5));
        assertEquals(original, again.previousStartsAt());
        assertEquals("Room 1", again.previousVenue());
        loginAs("emp1", Role.EMPLOYEE);
        RegistrationResponse seen = registrationService.mine("emp1").get(0);
        assertEquals(original, seen.previousStartsAt());
        assertEquals("Hall C", seen.venue());
    }

    @Test
    void anEditThatMovesNothingOrAnEventWithNobodyRegisteredLeavesNoTrace() {
        Event nobody = event("Quiet", 5, 9, 2);
        Event busy = event("Busy", 5, 13, 2);
        register("emp1", busy);
        loginAs("admin", Role.EVENT_ADMIN);
        assertNull(eventService.update(nobody.getId(), new EventRequest("Quiet", "Workshop", "Elsewhere", "d", nobody.getStartsAt().plusDays(1), nobody.getEndsAt().plusDays(1), 5)).previousStartsAt());
        assertNull(eventService.update(busy.getId(), new EventRequest("Busy renamed", "Workshop", "Room 1", "New text", busy.getStartsAt(), busy.getEndsAt(), 9)).previousStartsAt());
    }

    @Test
    void aWaitlistPromotionIsRecordedAndShown() {
        Event e = event("Small", 1, 9, 2);
        RegistrationResponse first = register("emp1", e);
        RegistrationResponse waiting = register("emp2", e, true, false);
        assertEquals("WAITLISTED", waiting.status());
        assertEquals(1, waiting.waitlistPosition());
        assertNull(waiting.promotedAt());
        loginAs("emp1", Role.EMPLOYEE);
        registrationService.cancel("emp1", first.id());
        loginAs("emp2", Role.EMPLOYEE);
        RegistrationResponse promoted = registrationService.mine("emp2").get(0);
        assertEquals("CONFIRMED", promoted.status());
        assertNotNull(promoted.promotedAt());
        // cancelling and coming back as a new place clears the old promotion
        registrationService.cancel("emp2", promoted.id());
        assertNull(register("emp2", e).promotedAt());
    }

    // ---------- who did it, and why; removing a person ----------

    @Test
    void anEmployeesCancellationKeepsWhoAndWhy() {
        Event e = event("Talk", 5, 9, 2);
        RegistrationResponse seat = register("emp1", e);
        loginAs("emp1", Role.EMPLOYEE);
        registrationService.cancel("emp1", seat.id(), "  Flu  ");
        Registration stored = registrations.findById(seat.id()).orElseThrow();
        assertEquals("emp1", stored.getCancelledBy());
        assertEquals("Flu", stored.getCancelReason());
        assertNotNull(stored.getCancelledAt());
    }

    @Test
    void anAdminRemovesOnePersonWithAReasonAndTheWaitlistMovesUp() {
        Event e = event("Small", 1, 9, 2);
        RegistrationResponse seat = register("emp1", e);
        register("emp2", e, true, false);
        register("emp3", e, true, false);
        loginAs("admin", Role.EVENT_ADMIN);
        RegistrationResponse removed = registrationService.remove(seat.id(), "admin", "  Left the company  ");
        assertEquals("CANCELLED", removed.status());
        assertTrue(removed.cancelledByOrganiser());
        assertEquals("Left the company", removed.cancelReason());
        List<RegistrationResponse> people = eventService.participants(e.getId());
        assertEquals(List.of("emp2", "emp3"), people.stream().map(RegistrationResponse::username).toList());
        assertEquals("CONFIRMED", people.get(0).status());
        assertNotNull(people.get(0).promotedAt());
        assertEquals(1, people.get(1).waitlistPosition());
        loginAs("emp1", Role.EMPLOYEE);
        RegistrationResponse told = registrationService.mine("emp1").get(0);
        assertTrue(told.cancelledByOrganiser());
        assertEquals("Left the company", told.cancelReason());
        assertEquals("admin", told.cancelledBy());
    }

    @Test
    void removalRulesAreEnforced() {
        Event e = event("Talk", 5, 9, 2);
        RegistrationResponse seat = register("emp1", e);
        loginAs("emp2", Role.EMPLOYEE);
        assertThrows(org.springframework.security.access.AccessDeniedException.class, () -> registrationService.remove(seat.id(), "emp2", "no"));
        loginAs("admin", Role.EVENT_ADMIN);
        registrationService.remove(seat.id(), "admin", "Reason");
        assertThrows(ConflictException.class, () -> registrationService.remove(seat.id(), "admin", "Again"));
        assertThrows(com.hackathon.event.exception.ResourceNotFoundException.class, () -> registrationService.remove(999_999L, "admin", "x"));
        // an event that has started cannot have people removed
        Event started = events.save(published("Started", LocalDateTime.now().minusHours(1)));
        Registration r = registrations.save(new Registration(started, users.findByUsername("emp3").orElseThrow(), RegistrationStatus.CONFIRMED));
        assertThrows(BusinessRuleException.class, () -> registrationService.remove(r.getId(), "admin", "Too late"));
    }

    private Event published(String title, LocalDateTime start) {
        Event e = new Event(title, "Workshop", "Room", "d", start, start.plusHours(2), 5, "admin");
        e.publish();
        return e;
    }

    @Test
    void aRemovalAndASelfCancellationAtOnceFillTwoSeatsFromTheWaitlist() throws Exception {
        Event e = event("Small", 2, 9, 2);
        RegistrationResponse one = register("emp1", e);
        RegistrationResponse two = register("emp2", e);
        register("emp3", e, true, false);
        register("emp4", e, true, false);
        register("emp5", e, true, false);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<?> a = pool.submit(() -> {
                loginAs("admin", Role.EVENT_ADMIN);
                registrationService.remove(one.id(), "admin", "Reason");
                SecurityContextHolder.clearContext();
            });
            Future<?> b = pool.submit(() -> {
                loginAs("emp2", Role.EMPLOYEE);
                registrationService.cancel("emp2", two.id());
                SecurityContextHolder.clearContext();
            });
            a.get();
            b.get();
        } finally {
            pool.shutdownNow();
        }
        assertEquals(2, registrations.countByEventAndStatus(e, RegistrationStatus.CONFIRMED));
        assertEquals(1, registrations.countByEventAndStatus(e, RegistrationStatus.WAITLISTED));
    }

    // ---------- lists, paging and search ----------

    @Test
    void upcomingEventsAreSearchedFilteredAndPagedInSql() {
        event("Cloud Security", 10, 9, 1);
        event("Yoga morning", 10, 10, 1);
        Event sports = new Event("Cricket 100%", "Sports", "Ground", "Fun_day", day.withHour(14), day.withHour(16), 10, "admin");
        sports.publish();
        events.save(sports);
        events.save(new Event("A draft", "Workshop", "Room", "d", day.withHour(17), day.withHour(18), 5, "admin")); // not published
        loginAs("emp1", Role.EMPLOYEE);
        assertEquals(List.of("Cloud Security", "Yoga morning", "Cricket 100%"), titles(eventService.upcoming("emp1", null, null)));
        assertEquals(List.of("Yoga morning"), titles(eventService.upcoming("emp1", "YOGA", null)));
        assertEquals(List.of("Cricket 100%"), titles(eventService.upcoming("emp1", "100%", null)));
        assertTrue(eventService.upcoming("emp1", "%", null).size() == 1); // "%" is text: only the title that contains it
        assertEquals(List.of("Cricket 100%"), titles(eventService.upcoming("emp1", "fun_", "sports")));
        assertEquals(List.of("Cricket 100%"), titles(eventService.upcoming("emp1", null, "SPORTS")));
        assertEquals(List.of("Yoga morning"), titles(eventService.upcoming("emp1", null, null, 1, 1)));
        assertThrows(FieldValidationException.class, () -> eventService.upcoming("emp1", null, null, 0, 101));
        assertEquals(3, eventService.upcoming("emp1", "  ", null).size());
    }

    private static List<String> titles(List<EventResponse> list) {
        return list.stream().map(EventResponse::title).toList();
    }

    @Test
    void theAdminListFiltersSearchesAndPages() {
        Event a = event("Alpha", 5, 9, 1);
        event("Beta", 5, 11, 1);
        events.save(new Event("Gamma draft", "Workshop", "Annex", "d", day.withHour(13), day.withHour(14), 5, "admin"));
        loginAs("admin", Role.EVENT_ADMIN);
        assertEquals(3, eventService.listAll(null).size());
        assertEquals(List.of("Gamma draft"), titles(eventService.listAll(EventStatus.DRAFT, null, null, null)));
        assertEquals(List.of("Alpha"), titles(eventService.listAll(null, "alp", null, null)));
        assertEquals(List.of("Gamma draft"), titles(eventService.listAll(null, "annex", null, null))); // matches the venue
        assertEquals(List.of("Beta"), titles(eventService.listAll(null, null, 1, 1)));
        assertNotNull(a);
    }

    @Test
    void participantsAreSearchedPagedAndKeepTheirRealWaitlistPlaces() {
        Event e = event("Small", 2, 9, 2);
        register("emp1", e);
        register("emp2", e);
        for (String u : List.of("emp3", "emp4", "emp5")) {
            register(u, e, true, false);
        }
        loginAs("admin", Role.EVENT_ADMIN);
        assertEquals(List.of("emp1", "emp2", "emp3", "emp4", "emp5"), usernames(eventService.participants(e.getId())));
        List<RegistrationResponse> second = eventService.participants(e.getId(), null, 1, 2);
        assertEquals(List.of("emp3", "emp4"), usernames(second));
        assertEquals(List.of(1, 2), second.stream().map(RegistrationResponse::waitlistPosition).toList());
        assertEquals(List.of("emp5"), usernames(eventService.participants(e.getId(), "employee 5", null, null)));
        assertEquals(3, eventService.participants(e.getId(), "emp5", null, null).get(0).waitlistPosition());
        assertTrue(eventService.participants(e.getId(), "%", null, null).isEmpty());
    }

    private static List<String> usernames(List<RegistrationResponse> list) {
        return list.stream().map(RegistrationResponse::username).toList();
    }

    @Test
    void myRegistrationsAreByStartWithScopeAndPaging() {
        Event soon = event("Soon", 5, 9, 1);
        Event later = event("Later", 5, 13, 1);
        Event past = events.save(published("Past", LocalDateTime.now().minusDays(3)));
        registrations.save(new Registration(past, users.findByUsername("emp1").orElseThrow(), RegistrationStatus.CONFIRMED));
        register("emp1", later);
        register("emp1", soon);
        loginAs("emp1", Role.EMPLOYEE);
        assertEquals(List.of("Past", "Soon", "Later"), mineTitles(null, null, null));
        assertEquals(List.of("Soon", "Later"), mineTitles("upcoming", null, null));
        assertEquals(List.of("Past"), mineTitles("PAST", null, null));
        assertEquals(List.of("Later"), mineTitles(null, 1, 2));
        assertThrows(FieldValidationException.class, () -> registrationService.mine("emp1", "someday", null, null));
    }

    private List<String> mineTitles(String scope, Integer page, Integer size) {
        return registrationService.mine("emp1", scope, page, size).stream().map(RegistrationResponse::eventTitle).toList();
    }

    @Test
    void theDashboardSaysWhatNeedsAttention() {
        Event soonFull = event("Soon and full", 1, 9, 1);
        soonFull = events.save(soonFull);
        register("emp1", soonFull);
        events.save(new Event("A draft", "Workshop", "Room", "d", day.withHour(15), day.withHour(16), 5, "admin"));
        Event far = new Event("Far away", "Workshop", "Room", "d", LocalDateTime.now().plusDays(60), LocalDateTime.now().plusDays(60).plusHours(1), 5, "admin");
        far.publish();
        events.save(far);
        loginAs("admin", Role.EVENT_ADMIN);
        EventDashboard d = eventService.dashboard();
        assertEquals(3, d.totalEvents());
        assertEquals(2, d.upcomingPublished());
        assertEquals(1, d.fullEvents());
        assertEquals(1, d.drafts());
        assertEquals(0, d.startingThisWeek()); // "day" is ten days away
        assertEquals(1, d.confirmedSeats());
    }
}
