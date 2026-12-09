package com.hackathon.maintenance.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.maintenance.config.Targets;
import com.hackathon.maintenance.dto.EventResponse;
import com.hackathon.maintenance.dto.NewRequest;
import com.hackathon.maintenance.dto.QueueCounts;
import com.hackathon.maintenance.dto.RequestResponse;
import com.hackathon.maintenance.dto.TechnicianBody;
import com.hackathon.maintenance.entity.Category;
import com.hackathon.maintenance.entity.MaintenanceRequest;
import com.hackathon.maintenance.entity.Priority;
import com.hackathon.maintenance.entity.RequestStatus;
import com.hackathon.maintenance.entity.Role;
import com.hackathon.maintenance.entity.Technician;
import com.hackathon.maintenance.entity.User;
import com.hackathon.maintenance.exception.BusinessRuleException;
import com.hackathon.maintenance.exception.ConflictException;
import com.hackathon.maintenance.exception.FieldValidationException;
import com.hackathon.maintenance.exception.ForbiddenActionException;
import com.hackathon.maintenance.exception.InvalidStatusException;
import com.hackathon.maintenance.repo.MaintenanceRequestRepository;
import com.hackathon.maintenance.repo.RequestEventRepository;
import com.hackathon.maintenance.repo.TechnicianRepository;
import com.hackathon.maintenance.repo.UserRepository;

/** The rules added in the hardening pass: the technician race, trades, targets, history, resident controls, duplicates, paging and search. */
@SpringBootTest
@ActiveProfiles("test")
class MaintenanceHardeningTest {

    @Autowired MaintenanceService service;
    @Autowired MaintenanceRequestRepository requests;
    @Autowired RequestEventRepository events;
    @Autowired TechnicianRepository technicians;
    @Autowired UserRepository users;
    @Autowired Targets targets;
    @Autowired Clock clock;

    Technician plumber;
    Technician electrician;
    Technician liftman;
    Technician generalist;

    @BeforeEach
    void setUp() {
        events.deleteAll();
        requests.deleteAll();
        technicians.deleteAll();
        users.deleteAll();
        users.save(new User("mgr", "x", "Manager", Role.FACILITY_MANAGER));
        users.save(new User("mgr2", "x", "Second Manager", Role.FACILITY_MANAGER));
        users.save(new User("res1", "x", "Resident One", Role.RESIDENT));
        users.save(new User("res2", "x", "Resident Two", Role.RESIDENT));
        plumber = technicians.save(new Technician("Ramesh", Category.PLUMBING, null));
        electrician = technicians.save(new Technician("Suresh", Category.ELECTRICAL, null));
        liftman = technicians.save(new Technician("Otis", Category.LIFT, null));
        generalist = technicians.save(new Technician("Vikas", Category.OTHER, null));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    static void loginAs(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "x",
                AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    RequestResponse raise(String resident, String category, String location, String priority) {
        loginAs(resident, Role.RESIDENT);
        return service.raise(resident, new NewRequest(category, "Something is wrong here", location, priority));
    }

    RequestResponse assign(Long id, Technician t) {
        loginAs("mgr", Role.FACILITY_MANAGER);
        return service.assign(id, t.getId(), false);
    }

    RequestResponse status(Long id, String target, String notes) {
        loginAs("mgr", Role.FACILITY_MANAGER);
        return service.updateStatus(id, target, notes);
    }

    RequestResponse resolve(Long id, Technician t) {
        assign(id, t);
        status(id, "in_progress", null);
        return status(id, "resolved", "Fixed it");
    }

    List<EventResponse> history(Long id, String user, boolean manager) {
        loginAs(user, manager ? Role.FACILITY_MANAGER : Role.RESIDENT);
        return service.events(id, user, manager);
    }

    List<RequestResponse> queue(RequestStatus status, Boolean active, Priority priority, Category category, Long technicianId, String aging,
                                Boolean overdue, String search, String sort, Integer page, Integer size) {
        loginAs("mgr", Role.FACILITY_MANAGER);
        return service.queue(status, active, priority, category, technicianId, aging, overdue, search, sort, page, size);
    }

    void backdate(Long id, int hoursAgo) {
        MaintenanceRequest r = requests.findById(id).orElseThrow();
        LocalDateTime created = LocalDateTime.now(clock).minusHours(hoursAgo);
        r.forceState(r.getStatus(), r.getTechnician(), created, r.getAssignedAt(), r.getStartedAt(), r.getResolvedAt(), r.getClosedAt(), r.getResolutionNotes());
        r.forceDue(targets.dueAt(r.getPriority(), created));
        requests.save(r);
    }

    // ---------- the technician race ----------

    @Test
    void makingATechnicianUnavailableNeverRacesPastAnAssignmentToThem() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        int inconsistent = 0;
        try {
            for (int i = 0; i < 60; i++) {
                Technician t = technicians.save(new Technician("Race " + i, Category.OTHER, null));
                RequestResponse r = raise("res1", "other", "Gate " + i, "low");
                CyclicBarrier barrier = new CyclicBarrier(2);
                List<Callable<Void>> tasks = List.of(() -> {
                    loginAs("mgr", Role.FACILITY_MANAGER);
                    try {
                        barrier.await();
                        service.setActive(t.getId(), false);
                    } catch (BusinessRuleException ex) {
                        // refused because the job landed first: the right answer
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                    return null;
                }, () -> {
                    loginAs("mgr2", Role.FACILITY_MANAGER);
                    try {
                        barrier.await();
                        service.assign(r.id(), t.getId(), false);
                    } catch (BusinessRuleException ex) {
                        // refused because the technician went unavailable first: also right
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                    return null;
                });
                for (Future<Void> f : pool.invokeAll(tasks)) {
                    f.get();
                }
                Technician after = technicians.findById(t.getId()).orElseThrow();
                long jobs = requests.countActiveJobs(t.getId(), List.of(RequestStatus.OPEN, RequestStatus.ASSIGNED, RequestStatus.IN_PROGRESS));
                if (!after.isActive() && jobs > 0) {
                    inconsistent++;
                }
            }
        } finally {
            pool.shutdownNow();
        }
        assertEquals(0, inconsistent, "a technician ended unavailable while holding an active job");
    }

    // ---------- trades ----------

    @Test
    void aMismatchedTradeNeedsConfirmationAndIsRecorded() {
        RequestResponse lift = raise("res1", "lift", "Block B", "high");
        loginAs("mgr", Role.FACILITY_MANAGER);
        ConflictException ex = assertThrows(ConflictException.class, () -> service.assign(lift.id(), electrician.getId(), false));
        assertTrue(ex.getMessage().contains("Suresh is an electrical technician and this is a lift request"), ex.getMessage());
        assertTrue(ex.getMessage().endsWith("Confirm to assign anyway."));
        assertEquals("OPEN", service.detail(lift.id(), "mgr", true).status(), "nothing was assigned");

        RequestResponse done = service.assign(lift.id(), electrician.getId(), true);
        assertEquals("ASSIGNED", done.status());
        assertTrue(done.tradeMismatch());
        assertTrue(history(lift.id(), "mgr", true).stream().anyMatch(e -> e.type().equals("ASSIGNED") && e.internal() && e.note().contains("trade differs")));

        // reassigning to the right trade clears the flag
        loginAs("mgr", Role.FACILITY_MANAGER);
        assertFalse(service.assign(lift.id(), liftman.getId(), false).tradeMismatch());
    }

    @Test
    void generalistsAndOtherRequestsNeverNeedConfirmation() {
        RequestResponse lift = raise("res1", "lift", "Block B", "high");
        assertFalse(assign(lift.id(), generalist).tradeMismatch(), "a generalist can take any request");
        RequestResponse other = raise("res1", "other", "Gate", "low");
        assertFalse(assign(other.id(), plumber).tradeMismatch(), "anyone can take an OTHER request");
        RequestResponse pipe = raise("res1", "plumbing", "Block A", "low");
        assertFalse(assign(pipe.id(), plumber).tradeMismatch());
    }

    @Test
    void residentsDoNotSeeTheTradeNote() {
        RequestResponse lift = raise("res1", "lift", "Block B", "high");
        loginAs("mgr", Role.FACILITY_MANAGER);
        service.assign(lift.id(), electrician.getId(), true);
        loginAs("res1", Role.RESIDENT);
        assertFalse(service.detail(lift.id(), "res1", false).tradeMismatch());
    }

    @Test
    void assigningTheTechnicianAlreadyOnTheRequestChangesNothing() {
        RequestResponse r = raise("res1", "plumbing", "A", "low");
        assign(r.id(), plumber);
        int before = history(r.id(), "mgr", true).size();
        assign(r.id(), plumber);
        assertEquals(before, history(r.id(), "mgr", true).size());
    }

    // ---------- targets ----------

    @Test
    void everyRequestGetsADueDateFromItsPriority() {
        for (Priority p : Priority.values()) {
            RequestResponse r = raise("res1", "other", "Gate " + p, p.name());
            assertEquals(targets.hoursFor(p), ChronoUnit.HOURS.between(r.createdAt(), r.dueAt()), p.name());
            assertFalse(r.overdue());
        }
        assertEquals(4, targets.hoursFor(Priority.EMERGENCY));
        assertEquals(24, targets.hoursFor(Priority.HIGH));
        assertEquals(72, targets.hoursFor(Priority.MEDIUM));
        assertEquals(168, targets.hoursFor(Priority.LOW));
    }

    @Test
    void anActiveRequestPastItsTargetIsOverdueAndAFinishedOneNever() {
        RequestResponse emergency = raise("res1", "lift", "Block B", "emergency");
        RequestResponse low = raise("res1", "garden", "Lawn", "low");
        backdate(emergency.id(), 7); // 4 hour target
        backdate(low.id(), 7);       // 7 day target
        loginAs("mgr", Role.FACILITY_MANAGER);
        RequestResponse late = service.detail(emergency.id(), "mgr", true);
        assertTrue(late.overdue());
        assertTrue(late.overdueHours() >= 2 && late.overdueHours() <= 4, "about 3 hours late: " + late.overdueHours());
        assertFalse(service.detail(low.id(), "mgr", true).overdue());
        assertEquals(1, service.counts().overdue());

        resolve(emergency.id(), liftman);
        assertFalse(service.detail(emergency.id(), "mgr", true).overdue(), "finished requests are never overdue");
        assertEquals(0, service.counts().overdue());
    }

    @Test
    void theQueueCanShowOnlyOverdueAndSortByDueDate() {
        RequestResponse a = raise("res1", "other", "A", "medium");
        RequestResponse b = raise("res1", "other", "B", "medium");
        RequestResponse c = raise("res1", "other", "C", "medium");
        backdate(a.id(), 80); // 8 hours late
        backdate(b.id(), 100); // 28 hours late
        List<RequestResponse> late = queue(null, null, null, null, null, null, true, null, "overdue", null, null);
        assertEquals(List.of(b.id(), a.id()), late.stream().map(RequestResponse::id).toList(), "only the late ones, the earliest due first");
        List<RequestResponse> all = queue(null, null, null, null, null, null, null, null, "overdue", null, null);
        assertEquals(c.id(), all.get(2).id());
    }

    // ---------- history ----------

    @Test
    void everyStepIsRecordedWithWhoDidItAndWhat() {
        RequestResponse r = raise("res1", "plumbing", "Block A", "high");
        assign(r.id(), plumber);
        loginAs("mgr", Role.FACILITY_MANAGER);
        service.assign(r.id(), generalist.getId(), false);
        status(r.id(), "in_progress", "Parts ordered, back Tuesday");
        status(r.id(), "resolved", "Replaced the joint");
        status(r.id(), "closed", null);

        List<EventResponse> h = history(r.id(), "mgr", true);
        assertEquals(List.of("REPORTED", "ASSIGNED", "REASSIGNED", "STARTED", "RESOLVED", "CLOSED"), h.stream().map(EventResponse::type).toList());
        assertEquals("Resident One", h.get(0).actorName());
        assertEquals("RESIDENT", h.get(0).actorRole());
        assertEquals("Manager", h.get(1).actorName());
        assertEquals("FACILITY_MANAGER", h.get(1).actorRole());
        assertEquals("Ramesh", h.get(2).fromTechnician());
        assertEquals("Vikas", h.get(2).toTechnician());
        assertEquals("ASSIGNED", h.get(3).fromStatus());
        assertEquals("IN_PROGRESS", h.get(3).toStatus());
        assertEquals("Replaced the joint", h.get(4).note());
        assertTrue(h.stream().allMatch(e -> e.at() != null));
    }

    @Test
    void aRemarkOnAnyStatusChangeIsKeptAndTheResidentSeesIt() {
        RequestResponse r = raise("res1", "plumbing", "Block A", "high");
        assign(r.id(), plumber);
        status(r.id(), "in_progress", "Parts ordered, back Tuesday");
        List<EventResponse> seen = history(r.id(), "res1", false);
        assertTrue(seen.stream().anyMatch(e -> e.type().equals("STARTED") && "Parts ordered, back Tuesday".equals(e.note())));
    }

    @Test
    void residentsDoNotSeeInternalNotesOrReassignments() {
        RequestResponse r = raise("res1", "plumbing", "Block A", "high");
        assign(r.id(), plumber);
        loginAs("mgr", Role.FACILITY_MANAGER);
        service.assign(r.id(), generalist.getId(), false);
        service.addManagerNote(r.id(), "Vendor invoice pending", true);
        service.addManagerNote(r.id(), "A technician will call you tomorrow", false);

        List<EventResponse> manager = history(r.id(), "mgr", true);
        assertTrue(manager.stream().anyMatch(e -> e.type().equals("REASSIGNED")));
        assertTrue(manager.stream().anyMatch(e -> e.internal() && e.note().contains("invoice")));

        List<EventResponse> resident = history(r.id(), "res1", false);
        assertFalse(resident.stream().anyMatch(e -> e.type().equals("REASSIGNED")));
        assertFalse(resident.stream().anyMatch(e -> e.internal()));
        assertTrue(resident.stream().anyMatch(e -> "A technician will call you tomorrow".equals(e.note())));
        assertTrue(resident.stream().anyMatch(e -> e.type().equals("ASSIGNED")));
    }

    @Test
    void aResidentCannotReadAnotherResidentsHistory() {
        RequestResponse r = raise("res1", "plumbing", "Block A", "high");
        loginAs("res2", Role.RESIDENT);
        assertThrows(ForbiddenActionException.class, () -> service.events(r.id(), "res2", false));
    }

    @Test
    void managerNotesWorkInAnyStateEvenClosed() {
        RequestResponse r = raise("res1", "plumbing", "Block A", "high");
        resolve(r.id(), plumber);
        status(r.id(), "closed", null);
        loginAs("mgr", Role.FACILITY_MANAGER);
        service.addManagerNote(r.id(), "Invoice paid", true);
        assertTrue(history(r.id(), "mgr", true).stream().anyMatch(e -> "Invoice paid".equals(e.note())));
    }

    // ---------- resident controls ----------

    @Test
    void aResidentCanCancelWhileOpenOrAssignedButNotOnceWorkHasStarted() {
        RequestResponse open = raise("res1", "garden", "Lawn", "low");
        loginAs("res1", Role.RESIDENT);
        RequestResponse cancelled = service.cancel(open.id(), "res1", "Raised by mistake");
        assertEquals("CANCELLED", cancelled.status());
        assertTrue(cancelled.residentActions().isEmpty());
        assertTrue(history(open.id(), "res1", false).stream().anyMatch(e -> e.type().equals("CANCELLED") && "Raised by mistake".equals(e.note())));

        RequestResponse assigned = raise("res1", "plumbing", "A", "low");
        assign(assigned.id(), plumber);
        loginAs("res1", Role.RESIDENT);
        assertEquals("CANCELLED", service.cancel(assigned.id(), "res1", null).status());
        // the technician is free again
        loginAs("mgr", Role.FACILITY_MANAGER);
        assertEquals(0, service.technicians().stream().filter(t -> t.name().equals("Ramesh")).findFirst().orElseThrow().activeJobs());

        RequestResponse started = raise("res1", "plumbing", "A", "low");
        assign(started.id(), plumber);
        status(started.id(), "in_progress", null);
        loginAs("res1", Role.RESIDENT);
        InvalidStatusException ex = assertThrows(InvalidStatusException.class, () -> service.cancel(started.id(), "res1", null));
        assertTrue(ex.getMessage().contains("Add a note instead"));
    }

    @Test
    void aCancelledRequestIsFinalAndTheManagerCannotChangeIt() {
        RequestResponse r = raise("res1", "garden", "Lawn", "low");
        loginAs("res1", Role.RESIDENT);
        service.cancel(r.id(), "res1", null);
        assertThrows(InvalidStatusException.class, () -> status(r.id(), "in_progress", null));
        loginAs("mgr", Role.FACILITY_MANAGER);
        assertThrows(InvalidStatusException.class, () -> service.assign(r.id(), plumber.getId(), true));
    }

    @Test
    void onlyTheOwnerMayCancelNoteConfirmOrReopen() {
        RequestResponse r = raise("res1", "plumbing", "A", "low");
        loginAs("res2", Role.RESIDENT);
        assertThrows(ForbiddenActionException.class, () -> service.cancel(r.id(), "res2", null));
        assertThrows(ForbiddenActionException.class, () -> service.addNote(r.id(), "res2", "hello"));
        assertThrows(ForbiddenActionException.class, () -> service.confirm(r.id(), "res2"));
        assertThrows(ForbiddenActionException.class, () -> service.reopen(r.id(), "res2", "no"));
    }

    @Test
    void managersCannotUseTheResidentActions() {
        RequestResponse r = raise("res1", "plumbing", "A", "low");
        loginAs("mgr", Role.FACILITY_MANAGER);
        assertThrows(AccessDeniedException.class, () -> service.cancel(r.id(), "mgr", null));
        assertThrows(AccessDeniedException.class, () -> service.addNote(r.id(), "mgr", "x"));
        assertThrows(AccessDeniedException.class, () -> service.confirm(r.id(), "mgr"));
        assertThrows(AccessDeniedException.class, () -> service.reopen(r.id(), "mgr", "x"));
    }

    @Test
    void aResidentCanAddNotesWhileTheRequestIsActiveButNotAfter() {
        RequestResponse r = raise("res1", "plumbing", "A", "low");
        loginAs("res1", Role.RESIDENT);
        service.addNote(r.id(), "res1", "It is getting worse");
        assertTrue(history(r.id(), "res1", false).stream().anyMatch(e -> e.type().equals("NOTE") && "It is getting worse".equals(e.note())));
        resolve(r.id(), plumber);
        loginAs("res1", Role.RESIDENT);
        assertThrows(InvalidStatusException.class, () -> service.addNote(r.id(), "res1", "too late"));
    }

    @Test
    void confirmingAResolvedRequestClosesIt() {
        RequestResponse r = raise("res1", "plumbing", "A", "low");
        loginAs("res1", Role.RESIDENT);
        assertThrows(InvalidStatusException.class, () -> service.confirm(r.id(), "res1"), "not resolved yet");
        resolve(r.id(), plumber);
        loginAs("res1", Role.RESIDENT);
        assertEquals(List.of("CONFIRM", "REOPEN"), service.detail(r.id(), "res1", false).residentActions());
        RequestResponse closed = service.confirm(r.id(), "res1");
        assertEquals("CLOSED", closed.status());
        assertNotNull(closed.closedAt());
        assertTrue(history(r.id(), "res1", false).stream().anyMatch(e -> e.type().equals("CLOSED") && e.actorRole().equals("RESIDENT")));
    }

    @Test
    void reopeningNeedsAReasonAndSendsItBackToInProgress() {
        RequestResponse r = raise("res1", "plumbing", "A", "low");
        resolve(r.id(), plumber);
        loginAs("res1", Role.RESIDENT);
        FieldValidationException missing = assertThrows(FieldValidationException.class, () -> service.reopen(r.id(), "res1", "  "));
        assertEquals("reason", missing.getField());
        RequestResponse reopened = service.reopen(r.id(), "res1", "The leak came back");
        assertEquals("IN_PROGRESS", reopened.status());
        assertEquals(1, reopened.reopenCount());
        assertNull(reopened.resolvedAt());
        assertTrue(history(r.id(), "res1", false).stream().anyMatch(e -> e.type().equals("REOPENED") && "The leak came back".equals(e.note())));
        // a request that is not resolved cannot be reopened
        assertThrows(InvalidStatusException.class, () -> service.reopen(r.id(), "res1", "again"));
    }

    @Test
    void reopeningStopsAfterTheAllowedDays() {
        RequestResponse r = raise("res1", "plumbing", "A", "low");
        resolve(r.id(), plumber);
        MaintenanceRequest stored = requests.findById(r.id()).orElseThrow();
        LocalDateTime longAgo = LocalDateTime.now(clock).minusDays(8);
        stored.forceState(stored.getStatus(), stored.getTechnician(), longAgo.minusDays(1), longAgo, longAgo, longAgo, null, "Fixed it");
        requests.save(stored);
        loginAs("res1", Role.RESIDENT);
        assertEquals(List.of("CONFIRM"), service.detail(r.id(), "res1", false).residentActions(), "no reopen after 7 days");
        assertThrows(BusinessRuleException.class, () -> service.reopen(r.id(), "res1", "still broken"));
    }

    @Test
    void aManagerSendingResolvedWorkBackAlsoCountsAsAReopen() {
        RequestResponse r = raise("res1", "plumbing", "A", "low");
        resolve(r.id(), plumber);
        RequestResponse back = status(r.id(), "in_progress", "Needs another visit");
        assertEquals(1, back.reopenCount());
        assertTrue(history(r.id(), "mgr", true).stream().anyMatch(e -> e.type().equals("REOPENED") && "Needs another visit".equals(e.note())));
    }

    @Test
    void residentActionsFollowTheState() {
        RequestResponse r = raise("res1", "plumbing", "A", "low");
        assertEquals(List.of("CANCEL", "NOTE"), r.residentActions());
        assign(r.id(), plumber);
        loginAs("res1", Role.RESIDENT);
        assertEquals(List.of("CANCEL", "NOTE"), service.detail(r.id(), "res1", false).residentActions());
        status(r.id(), "in_progress", null);
        loginAs("res1", Role.RESIDENT);
        assertEquals(List.of("NOTE"), service.detail(r.id(), "res1", false).residentActions());
        loginAs("mgr", Role.FACILITY_MANAGER);
        assertTrue(service.detail(r.id(), "mgr", true).residentActions().isEmpty(), "a manager gets none");
    }

    // ---------- duplicates ----------

    @Test
    void aSecondReportOfTheSameProblemIsFlaggedNotBlocked() {
        RequestResponse first = raise("res1", "lift", "Block B lift", "high");
        assertEquals(0, first.similarOpen());
        RequestResponse second = raise("res2", "lift", "  block b LIFT ", "high");
        assertEquals(1, second.similarOpen());
        loginAs("res2", Role.RESIDENT);
        var similar = service.similar("lift", "Block B lift");
        assertEquals(2, similar.count());
        assertEquals(first.number(), similar.items().get(0).number());
        assertEquals(0, service.similar("plumbing", "Block B lift").count(), "a different kind of problem");
        assertEquals(0, service.similar("lift", "Block C lift").count(), "a different place");
        assertEquals(0, service.similar(null, null).count());
    }

    @Test
    void markingADuplicateClosesItAndCountsTheReportOnTheOriginal() {
        RequestResponse original = raise("res1", "lift", "Block B lift", "high");
        RequestResponse again = raise("res2", "lift", "Block B lift", "high");
        loginAs("mgr", Role.FACILITY_MANAGER);
        RequestResponse closed = service.markDuplicate(again.id(), original.id());
        assertEquals("CLOSED", closed.status());
        assertEquals(original.number(), closed.duplicateOf());
        RequestResponse o = service.detail(original.id(), "mgr", true);
        assertEquals(2, o.reports());
        assertEquals("OPEN", o.status());
        assertTrue(history(again.id(), "res2", false).stream().anyMatch(e -> e.type().equals("DUPLICATE_OF") && e.note().contains(original.number())));
        assertTrue(history(original.id(), "mgr", true).stream().anyMatch(e -> e.type().equals("DUPLICATE_FOUND")));
        // linking a third report adds its reports too
        RequestResponse third = raise("res2", "lift", "Block B lift", "high");
        loginAs("mgr", Role.FACILITY_MANAGER);
        service.markDuplicate(third.id(), original.id());
        assertEquals(3, service.detail(original.id(), "mgr", true).reports());
    }

    @Test
    void duplicateLinksAreChecked() {
        RequestResponse a = raise("res1", "lift", "Block B", "high");
        RequestResponse b = raise("res2", "lift", "Block B", "high");
        loginAs("mgr", Role.FACILITY_MANAGER);
        assertThrows(BusinessRuleException.class, () -> service.markDuplicate(a.id(), a.id()));
        assertThrows(Exception.class, () -> service.markDuplicate(a.id(), 99999L));
        service.markDuplicate(b.id(), a.id());
        assertThrows(InvalidStatusException.class, () -> service.markDuplicate(b.id(), a.id()), "already closed");
        resolve(a.id(), liftman);
        RequestResponse c = raise("res2", "lift", "Block B", "high");
        loginAs("mgr", Role.FACILITY_MANAGER);
        assertThrows(InvalidStatusException.class, () -> service.markDuplicate(c.id(), a.id()), "the original is already resolved");
    }

    @Test
    void twoManagersLinkingTheSamePairInOppositeDirectionsDoNotDeadlock() throws Exception {
        for (int round = 0; round < 15; round++) {
            RequestResponse a = raise("res1", "lift", "Block B " + round, "high");
            RequestResponse b = raise("res2", "lift", "Block B " + round, "high");
            ExecutorService pool = Executors.newFixedThreadPool(2);
            CyclicBarrier barrier = new CyclicBarrier(2);
            try {
                List<Callable<Boolean>> tasks = List.of(() -> link(barrier, "mgr", a.id(), b.id()), () -> link(barrier, "mgr2", b.id(), a.id()));
                long winners = 0;
                for (Future<Boolean> f : pool.invokeAll(tasks)) {
                    if (f.get(20, java.util.concurrent.TimeUnit.SECONDS)) {
                        winners++;
                    }
                }
                assertEquals(1, winners, "exactly one link wins, the other is refused");
            } finally {
                pool.shutdownNow();
            }
        }
    }

    private boolean link(CyclicBarrier barrier, String manager, Long duplicate, Long original) throws Exception {
        loginAs(manager, Role.FACILITY_MANAGER);
        try {
            barrier.await();
            service.markDuplicate(duplicate, original);
            return true;
        } catch (InvalidStatusException ex) {
            return false;
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    // ---------- paging, search, filters, sort ----------

    private List<RequestResponse> seed(int n) {
        List<RequestResponse> all = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            Priority p = Priority.values()[i % 4];
            all.add(raise(i % 2 == 0 ? "res1" : "res2", i % 3 == 0 ? "plumbing" : "other", "Flat " + (100 + i), p.name()));
            backdate(all.get(i).id(), (n - i) * 5);
        }
        return all;
    }

    @Test
    void theQueueAndMyListAreOptionallyPagedInTheDatabase() {
        seed(25);
        assertEquals(25, queue(null, null, null, null, null, null, null, null, null, null, null).size(), "unpaged returns everything");
        List<RequestResponse> page0 = queue(null, null, null, null, null, null, null, null, "newest", 0, 10);
        List<RequestResponse> page2 = queue(null, null, null, null, null, null, null, null, "newest", 2, 10);
        assertEquals(10, page0.size());
        assertEquals(5, page2.size());
        assertEquals(25, new java.util.HashSet<>(
                List.of(page0, queue(null, null, null, null, null, null, null, null, "newest", 1, 10), page2).stream().flatMap(List::stream).map(RequestResponse::id).toList()).size(),
                "pages do not overlap");
        loginAs("res1", Role.RESIDENT);
        assertEquals(13, service.mine("res1", null, null, null, null).size());
        assertEquals(5, service.mine("res1", null, null, 1, 5).size());
        assertEquals(3, service.mine("res1", null, null, 2, 5).size());
    }

    @Test
    void pagingParametersAreValidated() {
        seed(3);
        assertEquals("size", assertThrows(FieldValidationException.class, () -> queue(null, null, null, null, null, null, null, null, null, 0, 0)).getField());
        assertEquals("size", assertThrows(FieldValidationException.class, () -> queue(null, null, null, null, null, null, null, null, null, 0, 101)).getField());
        assertEquals("page", assertThrows(FieldValidationException.class, () -> queue(null, null, null, null, null, null, null, null, null, -1, 10)).getField());
        assertEquals("sort", assertThrows(FieldValidationException.class, () -> queue(null, null, null, null, null, null, null, null, "random", null, null)).getField());
        assertEquals("aging", assertThrows(FieldValidationException.class, () -> queue(null, null, null, null, null, "ANCIENT", null, null, null, null, null)).getField());
    }

    @Test
    void searchFindsPlaceProblemResidentAndReference() {
        RequestResponse a = raise("res1", "plumbing", "Block A, Flat 101", "low");
        RequestResponse b = raise("res2", "lift", "Block C lobby", "low");
        assertEquals(List.of(a.id()), queue(null, null, null, null, null, null, null, "flat 101", null, null, null).stream().map(RequestResponse::id).toList());
        assertEquals(List.of(b.id()), queue(null, null, null, null, null, null, null, "two", null, null, null).stream().map(RequestResponse::id).toList(), "resident name");
        assertEquals(List.of(b.id()), queue(null, null, null, null, null, null, null, b.number(), null, null, null).stream().map(RequestResponse::id).toList(), "MR reference");
        assertEquals(List.of(a.id()), queue(null, null, null, null, null, null, null, a.number().toLowerCase().replace("-", ""), null, null, null).stream().map(RequestResponse::id).toList());
        assertEquals(2, queue(null, null, null, null, null, null, null, "something is wrong", null, null, null).size(), "description");
        loginAs("res1", Role.RESIDENT);
        assertEquals(1, service.mine("res1", null, "flat 101", null, null).size());
        assertEquals(1, service.mine("res1", null, a.number(), null, null).size());
        assertEquals(0, service.mine("res1", null, b.number(), null, null).size(), "someone else's reference");
    }

    @Test
    void wildcardsInTheSearchAreTakenLiterally() {
        raise("res1", "other", "Unit 5", "low");
        RequestResponse pct = raise("res1", "other", "Gate 50% off", "low");
        assertEquals(List.of(pct.id()), queue(null, null, null, null, null, null, null, "50%", null, null, null).stream().map(RequestResponse::id).toList());
        assertEquals(0, queue(null, null, null, null, null, null, null, "%", null, null, null).stream().filter(r -> !r.location().contains("%")).count());
        assertEquals(0, queue(null, null, null, null, null, null, null, "_", null, null, null).size(), "an underscore is not 'any character'");
    }

    @Test
    void filtersCombineAndTheTabsCountInOneQuery() {
        RequestResponse a = raise("res1", "plumbing", "A", "high");
        RequestResponse b = raise("res1", "plumbing", "B", "low");
        raise("res2", "lift", "C", "emergency");
        assign(a.id(), plumber);
        resolve(b.id(), plumber);
        assertEquals(List.of(a.id()), queue(RequestStatus.ASSIGNED, null, null, null, null, null, null, null, null, null, null).stream().map(RequestResponse::id).toList());
        assertEquals(2, queue(null, true, null, null, null, null, null, null, null, null, null).size(), "needs attention");
        assertEquals(1, queue(null, false, null, null, null, null, null, null, null, null, null).size(), "finished");
        assertEquals(List.of(a.id()), queue(null, null, Priority.HIGH, Category.PLUMBING, plumber.getId(), null, null, null, null, null, null).stream().map(RequestResponse::id).toList());
        assertEquals(2, queue(null, null, null, null, null, "FRESH", null, null, null, null, null).size(), "the two active requests are fresh");
        assertEquals(0, queue(null, null, null, null, null, "AGING", null, null, null, null, null).size());
        assertEquals(0, queue(null, null, null, null, null, "STALE", null, null, null, null, null).size());
        QueueCounts counts = service.counts();
        assertEquals(1L, counts.byStatus().get("OPEN"));
        assertEquals(1L, counts.byStatus().get("ASSIGNED"));
        assertEquals(1L, counts.byStatus().get("RESOLVED"));
        assertEquals(0L, counts.byStatus().get("CANCELLED"));
        assertEquals(2, counts.needsAttention());
    }

    @Test
    void theDefaultSortPutsEmergenciesFirstThenOldestAndFinishedLast() {
        RequestResponse lowOld = raise("res1", "other", "A", "low");
        RequestResponse highNew = raise("res1", "other", "B", "high");
        RequestResponse emergency = raise("res1", "other", "C", "emergency");
        RequestResponse highOld = raise("res1", "other", "D", "high");
        RequestResponse done = raise("res1", "plumbing", "E", "emergency");
        backdate(lowOld.id(), 50);
        backdate(highOld.id(), 30);
        backdate(highNew.id(), 5);
        resolve(done.id(), plumber);
        List<Long> order = queue(null, null, null, null, null, null, null, null, null, null, null).stream().map(RequestResponse::id).toList();
        assertEquals(List.of(emergency.id(), highOld.id(), highNew.id(), lowOld.id(), done.id()), order);
        List<Long> oldest = queue(null, null, null, null, null, null, null, null, "oldest", null, null).stream().map(RequestResponse::id).toList();
        assertEquals(lowOld.id(), oldest.get(0));
    }

    // ---------- the dashboard ----------

    @Test
    void theDashboardFiguresComeFromGroupedQueries() {
        RequestResponse a = raise("res1", "plumbing", "A", "emergency");
        RequestResponse b = raise("res1", "lift", "B", "low");
        RequestResponse c = raise("res2", "lift", "C", "low");
        backdate(a.id(), 7); // overdue emergency
        assign(a.id(), plumber);
        resolve(b.id(), liftman);
        loginAs("res2", Role.RESIDENT);
        service.cancel(c.id(), "res2", null);
        loginAs("mgr", Role.FACILITY_MANAGER);
        var d = service.dashboard();
        assertEquals(0, d.open());
        assertEquals(1, d.assigned());
        assertEquals(1, d.resolved());
        assertEquals(1, d.cancelled());
        assertEquals(1, d.overdue());
        assertEquals(1, d.emergencies());
        assertEquals(1, d.fresh());
        var lifts = d.byCategory().stream().filter(x -> x.category().equals("LIFT")).findFirst().orElseThrow();
        assertEquals(2, lifts.total());
        assertEquals(0, lifts.active());
        assertEquals(1, lifts.resolved(), "a cancelled request is not a resolved one");
        assertEquals(1, d.technicianLoad().stream().filter(t -> t.name().equals("Ramesh")).findFirst().orElseThrow().activeJobs());
    }

    // ---------- technicians ----------

    @Test
    void aTechnicianCanBeEditedWithTheNameStayingUnique() {
        loginAs("mgr", Role.FACILITY_MANAGER);
        var updated = service.updateTechnician(plumber.getId(), new TechnicianBody("Ramesh Pillai", "plumbing", "+91 98450 11201"));
        assertEquals("Ramesh Pillai", updated.name());
        assertEquals("+91 98450 11201", updated.phone());
        assertEquals("name", assertThrows(FieldValidationException.class, () -> service.updateTechnician(plumber.getId(), new TechnicianBody("suresh", "plumbing", null))).getField());
        assertEquals("trade", assertThrows(FieldValidationException.class, () -> service.updateTechnician(plumber.getId(), new TechnicianBody("Ramesh", "swimming", null))).getField());
        // keeping its own name is fine, and so is editing someone with active jobs
        RequestResponse r = raise("res1", "plumbing", "A", "low");
        assign(r.id(), plumber);
        loginAs("mgr", Role.FACILITY_MANAGER);
        var same = service.updateTechnician(plumber.getId(), new TechnicianBody("ramesh pillai", "other", null));
        assertEquals(1, same.activeJobs());
        assertEquals("OTHER", same.trade());
    }

    // ---------- the clock ----------

    @Test
    void timesFollowTheConfiguredClock() {
        LocalDateTime before = LocalDateTime.now(clock).minusSeconds(1);
        RequestResponse r = raise("res1", "other", "Gate", "low");
        LocalDateTime after = LocalDateTime.now(clock).plusSeconds(1);
        assertTrue(r.createdAt().isAfter(before) && r.createdAt().isBefore(after));
        assertEquals(0, r.createdAt().getNano() % 1000, "microseconds only, what the database keeps");
    }
}
