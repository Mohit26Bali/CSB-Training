package com.hackathon.visitors.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.Callable;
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

import com.hackathon.visitors.dto.GateRequests;
import com.hackathon.visitors.dto.VisitResponse;
import com.hackathon.visitors.dto.VisitorRequest;
import com.hackathon.visitors.entity.IdType;
import com.hackathon.visitors.entity.Role;
import com.hackathon.visitors.entity.User;
import com.hackathon.visitors.entity.Visit;
import com.hackathon.visitors.entity.VisitStatus;
import com.hackathon.visitors.exception.ConflictException;
import com.hackathon.visitors.exception.FieldValidationException;
import com.hackathon.visitors.exception.InvalidStatusException;
import com.hackathon.visitors.exception.ResourceNotFoundException;
import com.hackathon.visitors.repo.UserRepository;
import com.hackathon.visitors.repo.VisitRepository;

/** Walk-ins, refusing, undoing, forgotten check-outs, history, the booking limit, duplicates and paging. */
@SpringBootTest
@ActiveProfiles("test")
class GateRulesTest {

    @Autowired VisitService service;
    @Autowired VisitRepository visits;
    @Autowired UserRepository users;

    final LocalDate today = LocalDate.now();

    @BeforeEach
    void setUp() {
        visits.deleteAll();
        users.deleteAll();
        users.save(new User("guard", "x", "Guard One", Role.SECURITY_ADMIN));
        users.save(new User("emp1", "x", "Employee One", Role.EMPLOYEE));
        users.save(new User("emp2", "x", "Employee Two", Role.EMPLOYEE));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static void as(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                username, null, AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    private static void guard() {
        as("guard", Role.SECURITY_ADMIN);
    }

    private VisitResponse invite(String name, String phone, LocalDate date) {
        as("emp1", Role.EMPLOYEE);
        return service.invite("emp1", new VisitorRequest(name, phone, null, "Meeting", date, null));
    }

    private static GateRequests.WalkIn walkIn(String phone, IdType type, String last4) {
        return new GateRequests.WalkIn("Walk In", phone, null, "Delivery", "emp1", type, last4);
    }

    private static String field(Runnable run) {
        return assertThrows(FieldValidationException.class, run::run).getField();
    }

    @Test
    void aWalkInIsRecordedInsideForTheirHostWhoNeverSeesTheIdentification() {
        guard();
        VisitResponse w = service.walkIn(walkIn("9845011201", IdType.PAN, "a12b"), "guard");
        assertEquals("CHECKED_IN", w.status());
        assertTrue(w.walkIn());
        assertEquals("A12B", w.idLast4());
        assertThrows(ConflictException.class, () -> service.walkIn(walkIn("+91 98450 11201", null, null), "guard"));
        assertEquals("idLast4", field(() -> service.walkIn(walkIn("9845011202", IdType.PAN, null), "guard")));
        assertEquals("idType", field(() -> service.walkIn(walkIn("9845011202", null, "1234"), "guard")));
        assertEquals("hostUsername", field(() -> service.walkIn(
                new GateRequests.WalkIn("X", "9845011203", null, "y", "guard", null, null), "guard")));
        assertEquals(2, service.hosts("employee").size());

        as("emp1", Role.EMPLOYEE);
        VisitResponse seen = service.arrivals("emp1").get(0);
        assertNull(seen.idLast4());
        assertNull(seen.idType());
        assertEquals(List.of("WALK_IN"), service.myVisit(w.id(), "emp1").events().stream().map(e -> e.type()).toList());
        as("emp2", Role.EMPLOYEE);
        assertThrows(ResourceNotFoundException.class, () -> service.myVisit(w.id(), "emp2"));
    }

    @Test
    void entryCanBeRefusedWithAReason() {
        VisitResponse v = invite("Rakesh", "9845011201", today);
        guard();
        assertEquals("reason", field(() -> service.refuse(v.id(), " ")));
        VisitResponse refused = service.refuse(v.id(), "No identification");
        assertEquals("REFUSED", refused.status());
        assertEquals("No identification", refused.closeReason());
        assertThrows(InvalidStatusException.class, () -> service.checkIn(v.id(), "guard"));
        assertThrows(InvalidStatusException.class, () -> service.checkOut(v.id(), "guard"));
        assertEquals(1, service.stats().refusedToday());
    }

    @Test
    void aWrongCheckInCanBeUndoneSoonAfterAndNotLater() {
        VisitResponse v = invite("Rakesh", "9845011201", today);
        guard();
        service.checkIn(v.id(), "guard", IdType.PASSPORT, "9999");
        VisitResponse undone = service.undoCheckIn(v.id());
        assertEquals("EXPECTED", undone.status());
        assertNull(undone.idLast4());
        service.checkIn(v.id(), "guard");
        Visit stored = visits.findById(v.id()).orElseThrow();
        stored.checkIn("guard", LocalDateTime.now().minusMinutes(11));
        visits.save(stored);
        assertThrows(InvalidStatusException.class, () -> service.undoCheckIn(v.id()));

        VisitResponse w = service.walkIn(walkIn("9845011209", null, null), "guard");
        assertEquals("CANCELLED", service.undoCheckIn(w.id()).status());
    }

    @Test
    void someoneInsideSinceAnEarlierDayIsFlaggedAndNeedsANoteToClose() {
        VisitResponse v = invite("Rakesh", "9845011201", today);
        Visit stored = visits.findById(v.id()).orElseThrow();
        stored.checkIn("guard", LocalDateTime.now().minusDays(2));
        visits.save(stored);

        guard();
        assertEquals(v.id(), service.overstays().get(0).id());
        assertTrue(service.overstays().get(0).overstayed());
        assertEquals(1, service.stats().overstayed());
        assertEquals("note", field(() -> service.checkOut(v.id(), "guard")));
        assertEquals("CHECKED_OUT", service.checkOut(v.id(), "guard", "Left without signing out").status());
        assertEquals(0, service.overstays().size());
        assertEquals("Left without signing out", service.anyVisit(v.id()).events().stream()
                .filter(e -> e.type().equals("CHECKED_OUT")).findFirst().orElseThrow().note());
    }

    @Test
    void historyShowsWhatAChangeReplaced() {
        VisitResponse v = invite("Rakesh", "9845011201", today);
        service.update(v.id(), "emp1", new VisitorRequest("Sunita", "9845011299", null, "Meeting", today.plusDays(1), null));
        var changed = service.myVisit(v.id(), "emp1").events().get(1);
        assertEquals("CHANGED", changed.type());
        assertTrue(changed.note().contains("Rakesh → Sunita") && changed.note().contains("9845011299"), changed.note());
        assertEquals("Employee One", changed.actorName());
    }

    @Test
    void visitsCanOnlyBeBookedSoFarAheadAndOnlyTheSameNumberIsADuplicate() {
        assertEquals("expectedDate", field(() -> invite("A", "9845011201", today.plusDays(91))));
        invite("A", "9845011201", today.plusDays(90));
        invite("A", "+919777654321", today);
        invite("B", "7654321", today);
        assertThrows(ConflictException.class, () -> invite("C", "97776 54321", today));
    }

    @Test
    void listsArePagedAndTheTabsCount() {
        VisitResponse a = invite("Alpha", "9845011201", today);
        invite("Beta", "9845011202", today);
        invite("Gamma", "9845011203", today.plusDays(1));
        service.cancel(a.id(), "emp1");
        assertEquals(2, service.mine("emp1", null, null, "upcoming", null, null).size());
        assertEquals(1, service.mine("emp1", null, null, "today", null, null).size());
        assertEquals(1, service.mine("emp1", null, null, "history", null, null).size());
        assertEquals(1, service.mine("emp1", null, null, null, 1, 2).size());
        assertEquals(0, service.mine("emp1", null, "100%", null, null, null).size());
        assertEquals(3, service.mySummary("emp1").all());
        assertEquals(2, service.mySummary("emp1").upcoming());
        guard();
        assertEquals(1, service.gateList(null, null, null, 0, 1).size());
        assertEquals(2, service.gateList(null, VisitStatus.EXPECTED, "845011", 0, 2).size());
        assertEquals("size", field(() -> service.gateList(null, null, null, 0, 101)));
    }

    @Test
    void aNameWithDigitsInItDoesNotMatchPhoneNumbers() {
        invite("Walker 12", "9000000001", today);
        invite("Someone", "9845012345", today);
        guard();
        assertEquals(1, service.gateList(null, null, "walker 12").size());
        assertEquals(1, service.gateList(null, null, "98450 12").size());
    }

    @Test
    void refusingAndCheckingInAtOnceHasOneWinner() throws Exception {
        for (int i = 0; i < 4; i++) {
            VisitResponse v = invite("Race " + i, "984501130" + i, today);
            ExecutorService pool = Executors.newFixedThreadPool(2);
            try {
                int won = 0;
                for (Future<Boolean> f : pool.invokeAll(List.of(attempt(() -> service.checkIn(v.id(), "guard")),
                        attempt(() -> service.refuse(v.id(), "No"))))) {
                    won += f.get() ? 1 : 0;
                }
                assertEquals(1, won);
            } finally {
                pool.shutdownNow();
            }
        }
    }

    private static Callable<Boolean> attempt(Runnable run) {
        return () -> {
            guard();
            try {
                run.run();
                return true;
            } catch (InvalidStatusException refused) {
                return false;
            } finally {
                SecurityContextHolder.clearContext();
            }
        };
    }
}
