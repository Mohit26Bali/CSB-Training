package com.hackathon.expense.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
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
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.expense.dto.ExpenseRequest;
import com.hackathon.expense.dto.ExpenseResponse;
import com.hackathon.expense.entity.Role;
import com.hackathon.expense.entity.User;
import com.hackathon.expense.exception.ConflictException;
import com.hackathon.expense.exception.FieldValidationException;
import com.hackathon.expense.exception.ForbiddenActionException;
import com.hackathon.expense.exception.InvalidStatusException;
import com.hackathon.expense.exception.ResourceNotFoundException;
import com.hackathon.expense.repo.ExpenseEventRepository;
import com.hackathon.expense.repo.ExpenseRepository;
import com.hackathon.expense.repo.ReceiptRepository;
import com.hackathon.expense.repo.UserRepository;

/** Receipts, limits, age, duplicates, editing, returning, second approval, payment, export, history and paging. */
@SpringBootTest
@ActiveProfiles("test")
class ClaimRulesTest {

    @Autowired ExpenseService service;
    @Autowired ExpenseRepository expenses;
    @Autowired ReceiptRepository receipts;
    @Autowired ExpenseEventRepository events;
    @Autowired UserRepository users;
    @Autowired com.hackathon.expense.config.HistoryBackfill backfill;

    static final byte[] PDF = "%PDF-1.4 x".getBytes(StandardCharsets.US_ASCII);
    static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0 };

    @BeforeEach
    void setUp() {
        receipts.deleteAll();
        events.deleteAll();
        expenses.deleteAll();
        users.deleteAll();
        users.save(new User("mgr", "x", "Manager One", Role.MANAGER));
        users.save(new User("mgr2", "x", "Manager Two", Role.MANAGER));
        users.save(new User("emp", "x", "Employee", Role.EMPLOYEE));
        users.save(new User("emp2", "x", "Other", Role.EMPLOYEE));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    static void login(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, null,
                AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    static void emp() {
        login("emp", Role.EMPLOYEE);
    }

    static void mgr() {
        login("mgr", Role.MANAGER);
    }

    static void mgr2() {
        login("mgr2", Role.MANAGER);
    }

    static ExpenseRequest claim(String amount) {
        return new ExpenseRequest(LocalDate.now(), "TRAVEL", new BigDecimal(amount), "Taxi");
    }

    ExpenseResponse submit(String amount) {
        emp();
        return service.submit("emp", claim(amount));
    }

    ExpenseResponse withReceipt(String amount) {
        ExpenseResponse e = submit(amount);
        return service.attach("emp", e.id(), "bill.pdf", PDF);
    }

    @Test
    void aReceiptIsNeededFromFiveHundredAndIsCheckedByContent() {
        ExpenseResponse e = submit("500");
        assertTrue(e.receiptRequired());
        mgr();
        assertThrows(ConflictException.class, () -> service.approve(e.id(), "mgr"));
        emp();
        assertThrows(FieldValidationException.class, () -> service.attach("emp", e.id(), "x.pdf", "<html>".getBytes()));
        assertThrows(FieldValidationException.class, () -> service.attach("emp", e.id(), "x.pdf", new byte[0]));
        byte[] big = new byte[5 * 1024 * 1024 + 1];
        System.arraycopy(PDF, 0, big, 0, PDF.length);
        assertThrows(FieldValidationException.class, () -> service.attach("emp", e.id(), "x.pdf", big));
        assertTrue(service.attach("emp", e.id(), "../..\\evil name.exe", PNG).hasReceipt());
        var file = service.receipt(e.id(), "emp", false);
        assertEquals("image/png", file.contentType());
        assertTrue(file.fileName().endsWith(".png"));
        assertFalse(file.fileName().contains("/") || file.fileName().contains("\\"));
        login("emp2", Role.EMPLOYEE);
        assertThrows(ResourceNotFoundException.class, () -> service.receipt(e.id(), "emp2", false));
        mgr();
        assertEquals("APPROVED", service.approve(e.id(), "mgr").status());
        ExpenseResponse small = submit("499.99");
        mgr();
        assertEquals("APPROVED", service.approve(small.id(), "mgr").status());
    }

    @Test
    void amountAndAgeAreLimited() {
        emp();
        assertThrows(FieldValidationException.class, () -> service.submit("emp", claim("500000.01")));
        service.submit("emp", claim("500000"));
        LocalDate old = LocalDate.now().minusDays(91);
        assertThrows(FieldValidationException.class, () -> service.submit("emp", new ExpenseRequest(old, "MEALS", BigDecimal.TEN, "Old")));
        service.submit("emp", new ExpenseRequest(LocalDate.now().minusDays(90), "MEALS", BigDecimal.TEN, "Just in time"));
    }

    @Test
    void aRepeatNeedsAConfirmationAndIsMarkedForTheManager() {
        ExpenseResponse first = submit("100");
        assertFalse(first.possibleDuplicate());
        emp();
        assertThrows(ConflictException.class, () -> service.submit("emp", claim("100")));
        ExpenseResponse second = service.submit("emp", new ExpenseRequest(LocalDate.now(), "TRAVEL", new BigDecimal("100"), "Taxi back", true));
        assertTrue(second.possibleDuplicate());
        mgr();
        assertTrue(service.allExpenses(null, null, null).stream().allMatch(ExpenseResponse::possibleDuplicate));
        service.reject(second.id(), "Twice", "mgr");
        assertFalse(service.allExpenses(null, null, null).stream().filter(x -> x.id().equals(first.id())).findFirst().orElseThrow().possibleDuplicate());
    }

    @Test
    void theOwnerEditsAndWithdrawsOnlyWhileItIsOpen() {
        ExpenseResponse e = submit("100");
        assertTrue(e.canEdit());
        assertEquals(0, new BigDecimal("120").compareTo(service.edit("emp", e.id(), claim("120")).amount()));
        login("emp2", Role.EMPLOYEE);
        assertThrows(ResourceNotFoundException.class, () -> service.edit("emp2", e.id(), claim("1")));
        emp();
        assertEquals("WITHDRAWN", service.withdraw("emp", e.id()).status());
        assertThrows(InvalidStatusException.class, () -> service.edit("emp", e.id(), claim("1")));
        mgr();
        assertThrows(InvalidStatusException.class, () -> service.approve(e.id(), "mgr"));
    }

    @Test
    void aReturnedClaimIsCorrectedAndDecidedAgain() {
        ExpenseResponse e = submit("100");
        mgr();
        assertThrows(FieldValidationException.class, () -> service.sendBack(e.id(), " ", "mgr"));
        assertEquals("RETURNED", service.sendBack(e.id(), "Which client?", "mgr").status());
        assertThrows(InvalidStatusException.class, () -> service.approve(e.id(), "mgr"));
        emp();
        ExpenseResponse again = service.edit("emp", e.id(), claim("100"));
        assertEquals("PENDING", again.status());
        assertEquals(null, again.managerNote());
        assertEquals(List.of("PENDING", "RETURNED", "PENDING"), service.history(e.id(), "emp", false).stream().map(h -> h.status()).toList());
    }

    @Test
    void aLargeClaimNeedsTwoDifferentManagers() {
        ExpenseResponse e = withReceipt("50000.01");
        mgr();
        assertEquals("AWAITING_SECOND", service.approve(e.id(), "mgr").status());
        assertThrows(ForbiddenActionException.class, () -> service.approve(e.id(), "mgr"));
        assertEquals(1, service.dashboard().awaitingSecondCount());
        assertEquals(1, service.dashboard().summary().pendingCount());
        mgr2();
        assertEquals("APPROVED", service.approve(e.id(), "mgr2").status());
        ExpenseResponse exact = withReceipt("50000");
        mgr();
        assertEquals("APPROVED", service.approve(exact.id(), "mgr").status());
    }

    @Test
    void paymentCoversOnlyApprovedClaimsAllOrNothing() {
        ExpenseResponse a = submit("10");
        ExpenseResponse b = submit("20");
        mgr();
        service.approve(a.id(), "mgr");
        assertThrows(InvalidStatusException.class, () -> service.pay(List.of(a.id(), b.id()), "NEFT-1", "mgr"));
        assertEquals("APPROVED", service.allExpenses(null, null, null).stream().filter(x -> x.id().equals(a.id())).findFirst().orElseThrow().status(),
                "nothing was paid");
        service.approve(b.id(), "mgr");
        assertThrows(FieldValidationException.class, () -> service.pay(List.of(a.id()), "", "mgr"));
        assertEquals(2, service.pay(List.of(b.id(), a.id(), a.id()), "NEFT-1", "mgr").size());
        assertThrows(InvalidStatusException.class, () -> service.pay(List.of(a.id()), "NEFT-2", "mgr"));
        assertEquals(2, service.dashboard().summary().paidCount());
        assertEquals(0, service.dashboard().toPayCount());
        assertEquals(2, service.dashboard().summary().approvedCount(), "paid claims still count as approved money");
    }

    @Test
    void theExportIsSafeToOpenInASpreadsheet() {
        emp();
        ExpenseResponse e = service.submit("emp", new ExpenseRequest(LocalDate.now(), "MEALS", BigDecimal.TEN, "=HYPERLINK(\"http://x\",\"a\")"));
        mgr();
        service.approve(e.id(), "mgr");
        String csv = new String(service.export(LocalDate.now().minusDays(1), LocalDate.now()), StandardCharsets.UTF_8);
        assertTrue(csv.startsWith("claim,date,"));
        assertTrue(csv.contains("\"'=HYPERLINK(\"\"http://x\"\",\"\"a\"\")\""), csv);
        assertThrows(FieldValidationException.class, () -> service.export(LocalDate.now(), LocalDate.now().minusDays(1)));
    }

    @Test
    void listsArePagedInTheDatabase() {
        submit("1");
        submit("2");
        submit("3");
        emp();
        assertEquals(2, service.myExpenses("emp", null, null, null, 0, 2).size());
        assertEquals(1, service.myExpenses("emp", null, null, null, 1, 2).size());
        mgr();
        assertEquals(1, service.allExpenses(null, "travel", "employee", 0, 1).size());
        assertEquals(0, service.allExpenses(null, null, "%", null, null).size());
        assertThrows(FieldValidationException.class, () -> service.allExpenses(null, null, null, 0, 500));
    }

    @Test
    void anOldClaimGetsItsHistoryRebuiltOnce() throws Exception {
        com.hackathon.expense.entity.Expense old = new com.hackathon.expense.entity.Expense(users.findByUsername("emp").orElseThrow(), LocalDate.now(),
                com.hackathon.expense.entity.ExpenseCategory.MEALS, BigDecimal.TEN, "From before");
        old.decide(com.hackathon.expense.entity.ExpenseStatus.REJECTED, "mgr", "No receipt");
        Long id = expenses.save(old).getId();
        backfill.run(new org.springframework.boot.DefaultApplicationArguments());
        backfill.run(new org.springframework.boot.DefaultApplicationArguments());
        emp();
        assertEquals(List.of("PENDING", "REJECTED"), service.history(id, "emp", false).stream().map(h -> h.status()).toList());
        assertEquals("No receipt", service.history(id, "emp", false).get(1).note());
    }

    // ---------- parallel ----------

    private static int together(List<Callable<Object>> work, List<Runnable> logins) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(work.size());
        CyclicBarrier start = new CyclicBarrier(work.size());
        List<Future<Boolean>> results = new ArrayList<>();
        for (int i = 0; i < work.size(); i++) {
            Callable<Object> w = work.get(i);
            Runnable who = logins.get(i);
            results.add(pool.submit(() -> {
                who.run();
                start.await();
                try {
                    w.call();
                    return true;
                } catch (InvalidStatusException | ConflictException | ForbiddenActionException e) {
                    return false;
                } finally {
                    SecurityContextHolder.clearContext();
                }
            }));
        }
        int wins = 0;
        for (Future<Boolean> f : results) {
            wins += f.get() ? 1 : 0;
        }
        pool.shutdown();
        return wins;
    }

    @Test
    void withdrawingAndApprovingAtOnceCannotBothHappen() throws Exception {
        for (int round = 0; round < 12; round++) {
            emp();
            ExpenseResponse e = service.submit("emp", claim("" + (100 + round)));
            assertEquals(1, together(List.of(() -> service.withdraw("emp", e.id()), () -> service.approve(e.id(), "mgr")),
                    List.of(ClaimRulesTest::emp, ClaimRulesTest::mgr)), "round " + round);
        }
    }

    @Test
    void aDoubleClickedSubmitMakesOneClaim() throws Exception {
        for (int round = 0; round < 8; round++) {
            String amount = "" + (200 + round);
            assertEquals(1, together(List.of(() -> service.submit("emp", claim(amount)), () -> service.submit("emp", claim(amount))),
                    List.of(ClaimRulesTest::emp, ClaimRulesTest::emp)), "round " + round);
        }
    }
}
