package com.hackathon.helpdesk.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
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

import com.hackathon.helpdesk.config.HistoryBackfill;
import com.hackathon.helpdesk.dto.TicketRequest;
import com.hackathon.helpdesk.dto.TicketResponse;
import com.hackathon.helpdesk.entity.Role;
import com.hackathon.helpdesk.entity.Ticket;
import com.hackathon.helpdesk.entity.TicketStatus;
import com.hackathon.helpdesk.entity.User;
import com.hackathon.helpdesk.exception.BusinessRuleException;
import com.hackathon.helpdesk.exception.FieldValidationException;
import com.hackathon.helpdesk.exception.ForbiddenActionException;
import com.hackathon.helpdesk.exception.InvalidStatusException;
import com.hackathon.helpdesk.exception.ResourceNotFoundException;
import com.hackathon.helpdesk.repo.AttachmentRepository;
import com.hackathon.helpdesk.repo.TicketCommentRepository;
import com.hackathon.helpdesk.repo.TicketEventRepository;
import com.hackathon.helpdesk.repo.TicketRepository;
import com.hackathon.helpdesk.repo.UserRepository;

/** Cancel, confirm and reopen, waiting, triage, history, attachments, similar tickets, early closing and paging. */
@SpringBootTest
@ActiveProfiles("test")
class TicketLifecycleTest {

    @Autowired TicketService service;
    @Autowired TicketRepository tickets;
    @Autowired TicketCommentRepository comments;
    @Autowired TicketEventRepository events;
    @Autowired AttachmentRepository files;
    @Autowired UserRepository users;
    @Autowired HistoryBackfill backfill;

    @BeforeEach
    void setUp() {
        files.deleteAll();
        events.deleteAll();
        comments.deleteAll();
        tickets.deleteAll();
        users.deleteAll();
        users.save(new User("agent1", "x", "Agent One", Role.SUPPORT_AGENT));
        users.save(new User("emp1", "x", "Employee One", Role.EMPLOYEE));
        users.save(new User("emp2", "x", "Employee Two", Role.EMPLOYEE));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    static void login(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "x",
                AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    static void emp() {
        login("emp1", Role.EMPLOYEE);
    }

    static void agent() {
        login("agent1", Role.SUPPORT_AGENT);
    }

    TicketResponse raise(String title, String priority) {
        emp();
        return service.create("emp1", new TicketRequest(title, "It is broken", "network", priority));
    }

    TicketResponse move(Long id, String target, String note) {
        agent();
        return service.updateStatus(id, target, note, "agent1");
    }

    TicketResponse resolved(String title) {
        TicketResponse t = raise(title, "high");
        move(t.id(), "in_progress", null);
        return move(t.id(), "resolved", "Replaced the cable");
    }

    List<String> history(Long id) {
        agent();
        return service.detail(id, "agent1", true).events().stream().map(e -> e.type()).toList();
    }

    @Test
    void anOpenTicketCanBeCancelledByItsOwnerOnly() {
        TicketResponse t = raise("Never mind", "low");
        assertEquals(List.of("CANCEL"), t.employeeActions());
        login("emp2", Role.EMPLOYEE);
        assertThrows(ForbiddenActionException.class, () -> service.cancel(t.id(), "emp2", null));
        emp();
        assertEquals("CANCELLED", service.cancel(t.id(), "emp1", "Works now").status());
        assertThrows(InvalidStatusException.class, () -> move(t.id(), "in_progress", null));
        emp();
        assertThrows(InvalidStatusException.class, () -> service.comment(t.id(), "emp1", false, "hello", false));
    }

    @Test
    void confirmingClosesAndReopeningStartsANewDeadlineAndClearsTheAnswer() {
        TicketResponse t = resolved("VPN");
        emp();
        assertThrows(FieldValidationException.class, () -> service.reopen(t.id(), "emp1", " "));
        TicketResponse again = service.reopen(t.id(), "emp1", "Still drops");
        assertEquals("IN_PROGRESS", again.status());
        assertNull(again.resolution());
        assertTrue(again.dueAt().isAfter(t.dueAt()));
        move(t.id(), "resolved", "New router");
        emp();
        assertEquals("CLOSED", service.confirm(t.id(), "emp1").status());
        assertThrows(InvalidStatusException.class, () -> service.reopen(t.id(), "emp1", "again"));
        assertEquals(List.of("RAISED", "STARTED", "RESOLVED", "REOPENED", "RESOLVED", "CLOSED"), history(t.id()));
    }

    @Test
    void afterTheWindowReopeningIsTooLateAndClosingNeedsNoReason() {
        TicketResponse t = resolved("Old");
        Ticket stored = tickets.findById(t.id()).orElseThrow();
        stored.setResolvedAt(LocalDateTime.now().minusDays(6));
        tickets.save(stored);
        emp();
        assertThrows(BusinessRuleException.class, () -> service.reopen(t.id(), "emp1", "late"));
        assertEquals("CLOSED", move(t.id(), "closed", null).status());
        TicketResponse fresh = resolved("Fresh");
        assertEquals("note", assertThrows(FieldValidationException.class, () -> move(fresh.id(), "closed", null)).getField());
    }

    @Test
    void waitingPausesTheClockAndTheEmployeesReplyResumesIt() throws Exception {
        TicketResponse t = raise("Which port", "critical");
        move(t.id(), "in_progress", null);
        assertThrows(FieldValidationException.class, () -> move(t.id(), "waiting_on_employee", ""));
        TicketResponse waiting = move(t.id(), "waiting_on_employee", "Which port is it?");
        assertEquals("PAUSED", waiting.slaState());
        Thread.sleep(70_0);
        agent();
        service.comment(t.id(), "agent1", true, "Still waiting", false);
        assertEquals("WAITING_ON_EMPLOYEE", service.detail(t.id(), "agent1", true).ticket().status(), "only the employee's reply resumes it");
        emp();
        service.comment(t.id(), "emp1", false, "Port 4", false);
        TicketResponse back = service.detail(t.id(), "emp1", false).ticket();
        assertEquals("IN_PROGRESS", back.status());
        assertFalse(back.dueAt().isBefore(waiting.dueAt()));
        assertEquals("RESUMED", history(t.id()).get(history(t.id()).size() - 1));
    }

    @Test
    void triageMovesTheDeadlineAndIsRecorded() {
        TicketResponse t = raise("Everything is critical", "critical");
        agent();
        TicketResponse low = service.triage(t.id(), "software", "low", "agent1");
        assertEquals("LOW", low.priority());
        assertEquals(t.dueAt().plusHours(72 - 4), low.dueAt());
        assertTrue(service.detail(t.id(), "agent1", true).events().get(1).note().contains("critical → low"));
        assertThrows(FieldValidationException.class, () -> service.triage(t.id(), "plumbing", null, "agent1"));
    }

    @Test
    void attachmentsAreCheckedByContentLimitedAndPrivate() {
        TicketResponse t = raise("Screenshot", "low");
        byte[] png = { (byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0 };
        emp();
        var added = service.attach(t.id(), "emp1", false, "..\\..\\evil.exe", png).attachments();
        assertEquals("image/png", added.get(0).contentType());
        assertTrue(added.get(0).fileName().endsWith(".png"));
        assertFalse(added.get(0).fileName().contains("\\"));
        assertThrows(FieldValidationException.class, () -> service.attach(t.id(), "emp1", false, "a.png", new byte[] { 0, 1, 2 }));
        assertThrows(FieldValidationException.class, () -> service.attach(t.id(), "emp1", false, "a.txt", new byte[0]));
        service.attach(t.id(), "emp1", false, "log.txt", "line one\nline two".getBytes(StandardCharsets.UTF_8));
        assertEquals("text/plain", service.detail(t.id(), "emp1", false).attachments().get(1).contentType());
        service.attach(t.id(), "emp1", false, "b.pdf", "%PDF-1.4 x".getBytes());
        assertThrows(BusinessRuleException.class, () -> service.attach(t.id(), "emp1", false, "c.txt", "x".getBytes()));
        Long fileId = added.get(0).id();
        assertEquals(9, service.attachment(t.id(), fileId, "emp1", false).data().length);
        assertThrows(ResourceNotFoundException.class, () -> service.attachment(t.id(), fileId, "emp2", false));
        assertThrows(ResourceNotFoundException.class, () -> service.attachment(t.id() + 999, fileId, "emp1", false));
        login("emp2", Role.EMPLOYEE);
        assertThrows(ForbiddenActionException.class, () -> service.attach(t.id(), "emp2", false, "x.txt", "x".getBytes()));
    }

    @Test
    void similarShowsMyUnfinishedTicketsInThatCategory() {
        raise("One", "low");
        resolved("Two");
        login("emp2", Role.EMPLOYEE);
        assertEquals(0, service.similar("emp2", "network").count());
        emp();
        assertEquals(1, service.similar("emp1", "network").count());
        assertEquals(0, service.similar("emp1", "email").count());
    }

    @Test
    void theQueueIsPagedFilteredAndCountedInTheDatabase() {
        TicketResponse a = raise("Alpha 100%", "low");
        TicketResponse b = raise("Beta", "critical");
        agent();
        assertEquals(List.of(b.id()), service.queue("agent1", null, true, null, null, false, null, 0, 1).stream().map(TicketResponse::id).toList());
        assertEquals(List.of(a.id()), service.queue("agent1", null, true, null, null, false, "100%", null, null).stream().map(TicketResponse::id).toList());
        assertEquals(0, service.queue("agent1", null, true, null, null, true, null, null, null).size());
        assertEquals(2, service.counts("agent1").active());
        Ticket late = tickets.findById(a.id()).orElseThrow();
        late.setDueAt(LocalDateTime.now().minusHours(1));
        tickets.save(late);
        assertEquals(1, service.queue("agent1", null, true, null, null, true, null, null, null).size());
        assertEquals(1, service.counts("agent1").overdue());
        emp();
        assertEquals(1, service.mine("emp1", null, null, 0, 1).size());
        assertThrows(FieldValidationException.class, () -> service.mine("emp1", null, null, 0, 500));
    }

    @Test
    void anOldTicketGetsItsHistoryRebuiltOnce() throws Exception {
        Ticket old = new Ticket("Old", "x", com.hackathon.helpdesk.entity.Category.EMAIL, com.hackathon.helpdesk.entity.Priority.LOW,
                users.findByUsername("emp1").orElseThrow());
        old.assignTo(users.findByUsername("agent1").orElseThrow(), LocalDateTime.now());
        old.forceStatus(TicketStatus.CLOSED);
        old.setResolution("Done");
        old.setResolvedAt(LocalDateTime.now().minusDays(3));
        old.setClosedAt(LocalDateTime.now().minusDays(2));
        Long id = tickets.save(old).getId();
        backfill.run(new DefaultApplicationArguments());
        backfill.run(new DefaultApplicationArguments());
        assertEquals(3, history(id).size());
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
    void theEmployeeReopeningAndAnAgentClosingCannotBothWin() throws Exception {
        for (int round = 0; round < 12; round++) {
            TicketResponse t = resolved("Race " + round);
            long wins = race(() -> service.reopen(t.id(), "emp1", "Still broken"), () -> service.updateStatus(t.id(), "closed", "Done by phone", "agent1"),
                    TicketLifecycleTest::emp, TicketLifecycleTest::agent);
            assertEquals(1, wins, "round " + round);
        }
    }

    @Test
    void aReplyAndAResolveAtOnceEndResolved() throws Exception {
        for (int round = 0; round < 12; round++) {
            TicketResponse t = raise("Reply race " + round, "low");
            move(t.id(), "in_progress", null);
            move(t.id(), "waiting_on_employee", "Which?");
            race(() -> service.comment(t.id(), "emp1", false, "That one", false), () -> service.updateStatus(t.id(), "resolved", "Done", "agent1"),
                    TicketLifecycleTest::emp, TicketLifecycleTest::agent);
            agent();
            assertEquals("RESOLVED", service.detail(t.id(), "agent1", true).ticket().status(), "round " + round);
        }
    }
}
