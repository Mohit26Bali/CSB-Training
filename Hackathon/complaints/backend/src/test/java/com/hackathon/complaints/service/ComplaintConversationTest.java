package com.hackathon.complaints.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.complaints.config.TargetBackfill;
import com.hackathon.complaints.dto.ComplaintRequest;
import com.hackathon.complaints.dto.ComplaintResponse;
import com.hackathon.complaints.entity.Complaint;
import com.hackathon.complaints.entity.ComplaintStatus;
import com.hackathon.complaints.entity.Role;
import com.hackathon.complaints.entity.User;
import com.hackathon.complaints.exception.BusinessRuleException;
import com.hackathon.complaints.exception.ConflictException;
import com.hackathon.complaints.exception.FieldValidationException;
import com.hackathon.complaints.exception.ForbiddenActionException;
import com.hackathon.complaints.exception.InvalidStatusException;
import com.hackathon.complaints.repo.ComplaintEventRepository;
import com.hackathon.complaints.repo.ComplaintRepository;
import com.hackathon.complaints.repo.UserRepository;

/** Replies, waiting, withdraw, confirm and reopen, internal notes, triage, targets, closing early, similar complaints and paging. */
@SpringBootTest
@ActiveProfiles("test")
class ComplaintConversationTest {

    @Autowired ComplaintService service;
    @Autowired ComplaintRepository complaints;
    @Autowired ComplaintEventRepository events;
    @Autowired UserRepository users;
    @Autowired TargetBackfill backfill;

    @BeforeEach
    void setUp() {
        events.deleteAll();
        complaints.deleteAll();
        users.deleteAll();
        users.save(new User("agent1", "x", "Agent One", Role.SUPPORT_AGENT));
        users.save(new User("agent2", "x", "Agent Two", Role.SUPPORT_AGENT));
        users.save(new User("cust1", "x", "Customer One", Role.CUSTOMER));
        users.save(new User("cust2", "x", "Customer Two", Role.CUSTOMER));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    static void login(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "x",
                AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    static void customer() {
        login("cust1", Role.CUSTOMER);
    }

    static void agent() {
        login("agent1", Role.SUPPORT_AGENT);
    }

    ComplaintResponse file(String subject, String priority) {
        customer();
        return service.file("cust1", new ComplaintRequest(subject, "Something went wrong", "billing", priority));
    }

    ComplaintResponse move(Long id, String target, String note) {
        agent();
        return service.updateStatus(id, target, note, "agent1");
    }

    ComplaintResponse resolved(String subject) {
        ComplaintResponse c = file(subject, "high");
        move(c.id(), "in_progress", null);
        return move(c.id(), "resolved", "Refunded");
    }

    ComplaintResponse read(Long id) {
        agent();
        return service.detail(id, "agent1", true).complaint();
    }

    List<String> timeline(Long id, boolean asAgent) {
        if (asAgent) {
            agent();
        } else {
            customer();
        }
        return service.detail(id, asAgent ? "agent1" : "cust1", asAgent).timeline().stream().map(e -> e.type()).toList();
    }

    @Test
    void waitingForTheCustomerPausesTheClockAndAReplyResumesWork() throws Exception {
        ComplaintResponse c = file("Where is my order", "urgent");
        move(c.id(), "in_progress", null);
        assertThrows(FieldValidationException.class, () -> move(c.id(), "waiting_on_customer", " "));
        ComplaintResponse waiting = move(c.id(), "waiting_on_customer", "Which order number?");
        assertEquals("WAITING_ON_CUSTOMER", waiting.status());
        assertFalse(waiting.overdue());
        assertThrows(BusinessRuleException.class, () -> service.assign(c.id(), null, "agent1"));
        LocalDateTime due = waiting.resolutionDueAt();
        Thread.sleep(30);
        customer();
        ComplaintResponse back = service.reply(c.id(), "cust1", "Order 4411");
        assertEquals("IN_PROGRESS", back.status());
        assertTrue(back.resolutionDueAt().isAfter(due), "the wait is added to the target");
        assertTrue(Duration.between(due, back.resolutionDueAt()).toMillis() >= 25);
    }

    @Test
    void repliesAreOnlyForTheOwnerWhileItIsUnfinished() {
        ComplaintResponse c = resolved("Done already");
        customer();
        assertThrows(InvalidStatusException.class, () -> service.reply(c.id(), "cust1", "hello"));
        ComplaintResponse open = file("Open one", "low");
        login("cust2", Role.CUSTOMER);
        assertThrows(ForbiddenActionException.class, () -> service.reply(open.id(), "cust2", "hello"));
        assertThrows(ForbiddenActionException.class, () -> service.withdraw(open.id(), "cust2", null));
    }

    @Test
    void anOpenComplaintCanBeWithdrawnButNotOnceWorkStarted() {
        ComplaintResponse c = file("Never mind", "low");
        customer();
        assertEquals("WITHDRAWN", service.withdraw(c.id(), "cust1", "Sorted").status());
        assertThrows(InvalidStatusException.class, () -> move(c.id(), "in_progress", null));
        assertThrows(InvalidStatusException.class, () -> service.message(c.id(), "hi", false, "agent1"));
        ComplaintResponse started = file("Started", "low");
        move(started.id(), "in_progress", null);
        customer();
        assertThrows(InvalidStatusException.class, () -> service.withdraw(started.id(), "cust1", null));
    }

    @Test
    void confirmingClosesAndReopeningClearsTheOldAnswerAndRating() {
        ComplaintResponse c = resolved("Not fixed yet");
        customer();
        service.feedback(c.id(), "cust1", 1, "Nope");
        assertThrows(FieldValidationException.class, () -> service.reopen(c.id(), "cust1", "  "));
        ComplaintResponse again = service.reopen(c.id(), "cust1", "Money has not arrived");
        assertEquals("IN_PROGRESS", again.status());
        assertNull(again.resolution());
        assertNull(again.rating());
        assertTrue(timeline(c.id(), false).contains("FEEDBACK"), "the old rating stays in the history");
        move(c.id(), "resolved", "Sent again");
        customer();
        assertEquals(5, service.feedback(c.id(), "cust1", 5, null).rating());
        assertEquals("CLOSED", service.confirm(c.id(), "cust1").status());
        assertThrows(InvalidStatusException.class, () -> service.reopen(c.id(), "cust1", "again"));
    }

    @Test
    void afterTheWindowTheCustomerCannotReopenAndTheAgentNeedsNoReason() {
        ComplaintResponse c = resolved("Old one");
        Complaint stored = complaints.findById(c.id()).orElseThrow();
        stored.forceState(ComplaintStatus.RESOLVED, LocalDateTime.now().minusDays(20), LocalDateTime.now().minusDays(8), null, "Refunded");
        complaints.save(stored);
        customer();
        assertThrows(BusinessRuleException.class, () -> service.reopen(c.id(), "cust1", "late"));
        assertFalse(service.detail(c.id(), "cust1", false).complaint().customerActions().contains("REOPEN"));
        assertEquals("CLOSED", move(c.id(), "closed", null).status());
    }

    @Test
    void closingEarlyNeedsAReason() {
        ComplaintResponse c = resolved("Too quick");
        FieldValidationException e = assertThrows(FieldValidationException.class, () -> move(c.id(), "closed", null));
        assertEquals("note", e.getField());
        assertEquals("CLOSED", move(c.id(), "closed", "Customer confirmed on the phone").status());
    }

    @Test
    void internalNotesNeverReachTheCustomer() {
        ComplaintResponse c = file("Private chatter", "low");
        agent();
        service.message(c.id(), "Check with finance", true, "agent1");
        assertNull(read(c.id()).firstRespondedAt(), "a private note is not an answer");
        agent();
        service.message(c.id(), "We are on it", false, "agent1");
        assertTrue(read(c.id()).firstRespondedAt() != null);
        assertEquals(List.of("FILED", "NOTE", "REPLY"), timeline(c.id(), true));
        assertEquals(List.of("FILED", "REPLY"), timeline(c.id(), false));
        customer();
        assertFalse(service.detail(c.id(), "cust1", false).toString().contains("finance"));
    }

    @Test
    void triageMovesTheTargetsAndIsRecorded() {
        ComplaintResponse c = file("Everything is urgent", "urgent");
        agent();
        ComplaintResponse low = service.triage(c.id(), "delivery", "low", "agent1");
        assertEquals("LOW", low.priority());
        assertEquals("DELIVERY", low.category());
        assertEquals(c.resolutionDueAt().plusHours(240 - 24), low.resolutionDueAt());
        assertEquals(c.responseDueAt().plusHours(48 - 2), low.responseDueAt());
        assertTrue(service.detail(c.id(), "agent1", true).timeline().get(1).note().contains("urgent → low"));
        assertThrows(FieldValidationException.class, () -> service.triage(c.id(), "weather", null, "agent1"));
        move(c.id(), "in_progress", null);
        move(c.id(), "resolved", "Done");
        assertThrows(InvalidStatusException.class, () -> service.triage(c.id(), null, "high", "agent1"));
    }

    @Test
    void overdueComplaintsAreFlaggedAndFilterable() throws Exception {
        ComplaintResponse late = file("Late", "urgent");
        file("Fresh", "low");
        Complaint stored = complaints.findById(late.id()).orElseThrow();
        stored.forceState(ComplaintStatus.OPEN, LocalDateTime.now().minusHours(30), null, null, null);
        complaints.save(stored);
        backfill.run(new DefaultApplicationArguments());
        agent();
        List<ComplaintResponse> overdue = service.queue("agent1", null, true, null, null, null, true, null, null, null);
        assertEquals(List.of(late.id()), overdue.stream().map(ComplaintResponse::id).toList());
        assertTrue(overdue.get(0).overdue());
        assertEquals(1, service.counts("agent1").overdue());
        assertEquals(1, service.statistics("agent1").overdue());
    }

    @Test
    void resolvingAColleaguesComplaintNeedsAConfirmation() {
        ComplaintResponse c = file("Not mine", "low");
        agent();
        service.assign(c.id(), "agent2", "agent1");
        move(c.id(), "in_progress", null);
        ConflictException e = assertThrows(ConflictException.class, () -> move(c.id(), "resolved", "Fixed"));
        assertTrue(e.getMessage().contains("Agent Two"));
        agent();
        assertEquals("agent2", service.updateStatus(c.id(), "resolved", "Fixed", true, "agent1").assigneeUsername());
    }

    @Test
    void similarShowsOnlyMyUnfinishedOnesInThatCategory() {
        file("Charged twice", "low");
        resolved("Another billing one");
        login("cust2", Role.CUSTOMER);
        assertEquals(0, service.similar("cust2", "billing").count());
        customer();
        assertEquals(1, service.similar("cust1", "billing").count());
        assertEquals(0, service.similar("cust1", "delivery").count());
        assertThrows(FieldValidationException.class, () -> service.similar("cust1", "weather"));
    }

    @Test
    void listsArePagedAndSearchedInTheDatabase() {
        ComplaintResponse a = file("Alpha 100% wrong", "low");
        ComplaintResponse b = file("Beta", "urgent");
        agent();
        assertEquals(List.of(b.id()), service.queue("agent1", null, true, null, null, null, false, null, 0, 1).stream().map(ComplaintResponse::id).toList());
        assertEquals(List.of(a.id()), service.queue("agent1", null, true, null, null, null, false, null, 1, 1).stream().map(ComplaintResponse::id).toList());
        assertEquals(1, service.queue("agent1", null, true, null, null, null, false, "100%", null, null).size());
        assertEquals(0, service.queue("agent1", null, true, null, null, null, false, "_eta", null, null).size());
        assertEquals(List.of(a.id()), service.queue("agent1", null, true, null, null, null, false, a.number().toLowerCase(), null, null)
                .stream().map(ComplaintResponse::id).toList());
        assertEquals(2, service.counts("agent1").active());
        customer();
        assertEquals(1, service.mine("cust1", null, null, 0, 1).size());
        assertThrows(FieldValidationException.class, () -> service.mine("cust1", null, null, 0, 500));
    }

    // ---------- parallel ----------

    private static long race(Callable<Object> one, Callable<Object> two, Runnable loginOne, Runnable loginTwo) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CyclicBarrier start = new CyclicBarrier(2);
        List<Future<Boolean>> results = new ArrayList<>();
        List<Callable<Object>> work = List.of(one, two);
        List<Runnable> logins = List.of(loginOne, loginTwo);
        for (int i = 0; i < 2; i++) {
            Callable<Object> w = work.get(i);
            Runnable who = logins.get(i);
            results.add(pool.submit(() -> {
                who.run();
                start.await();
                try {
                    w.call();
                    return true;
                } catch (InvalidStatusException | FieldValidationException e) {
                    return false;
                } finally {
                    SecurityContextHolder.clearContext();
                }
            }));
        }
        long wins = 0;
        for (Future<Boolean> f : results) {
            wins += f.get() ? 1 : 0;
        }
        pool.shutdown();
        return wins;
    }

    @Test
    void theCustomerReopeningAndAnAgentClosingCannotBothWin() throws Exception {
        for (int round = 0; round < 12; round++) {
            ComplaintResponse c = resolved("Race " + round);
            long wins = race(() -> service.reopen(c.id(), "cust1", "Still broken"), () -> service.updateStatus(c.id(), "closed", "Done by phone", "agent1"),
                    ComplaintConversationTest::customer, ComplaintConversationTest::agent);
            assertEquals(1, wins, "round " + round);
            assertTrue(List.of("IN_PROGRESS", "CLOSED").contains(read(c.id()).status()));
        }
    }

    @Test
    void aReplyAndAResolveAtOnceLeaveAConsistentRecord() throws Exception {
        for (int round = 0; round < 12; round++) {
            ComplaintResponse c = file("Reply race " + round, "low");
            move(c.id(), "in_progress", null);
            move(c.id(), "waiting_on_customer", "Order number?");
            race(() -> service.reply(c.id(), "cust1", "4411"), () -> service.updateStatus(c.id(), "resolved", "Refunded", "agent1"),
                    ComplaintConversationTest::customer, ComplaintConversationTest::agent);
            ComplaintResponse after = read(c.id());
            assertEquals("RESOLVED", after.status(), "the resolve is legal in either order; round " + round);
        }
    }
}
