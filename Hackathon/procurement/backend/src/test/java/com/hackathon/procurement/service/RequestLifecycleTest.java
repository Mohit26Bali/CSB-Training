package com.hackathon.procurement.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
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

import com.hackathon.procurement.dto.PurchaseResponse;
import com.hackathon.procurement.dto.RequestSubmission;
import com.hackathon.procurement.entity.Role;
import com.hackathon.procurement.entity.User;
import com.hackathon.procurement.exception.ConflictException;
import com.hackathon.procurement.exception.FieldValidationException;
import com.hackathon.procurement.exception.InvalidStatusException;
import com.hackathon.procurement.exception.ResourceNotFoundException;
import com.hackathon.procurement.repo.PurchaseRequestRepository;
import com.hackathon.procurement.repo.UserRepository;

/** Withdrawing, cancelling, the price paid, receipt, history and paging, with a budget of 100,000. */
@SpringBootTest(properties = "app.budget.monthly-limit=100000")
@ActiveProfiles("test")
class RequestLifecycleTest {

    @Autowired ProcurementService service;
    @Autowired PurchaseRequestRepository requests;
    @Autowired UserRepository users;

    @BeforeEach
    void setUp() {
        requests.deleteAll();
        users.deleteAll();
        users.save(new User("pm", "x", "Procurement One", Role.PROCUREMENT_MANAGER));
        users.save(new User("emp", "x", "Employee One", Role.EMPLOYEE));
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

    private static void employee() {
        as("emp", Role.EMPLOYEE);
    }

    private static void manager() {
        as("pm", Role.PROCUREMENT_MANAGER);
    }

    private PurchaseResponse submit(String unitCost) {
        employee();
        return service.submit("emp", new RequestSubmission("Laptop", "HARDWARE", 1, new BigDecimal(unitCost), "Needed"));
    }

    private PurchaseResponse approved(String unitCost) {
        PurchaseResponse r = submit(unitCost);
        manager();
        return service.approve(r.id(), "pm");
    }

    private BigDecimal spent() {
        manager();
        return service.dashboard().spentThisMonth();
    }

    private static void assertMoney(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), "expected " + expected + " but was " + actual);
    }

    @Test
    void aRequestOverTheWholeBudgetIsRefusedAtOnce() {
        assertEquals("estimatedUnitCost", assertThrows(FieldValidationException.class, () -> submit("100000.01")).getField());
        assertEquals("PENDING", submit("100000").status());
    }

    @Test
    void onlyTheRequesterWithdrawsAndOnlyWhilePending() {
        PurchaseResponse r = submit("100");
        as("emp2", Role.EMPLOYEE);
        assertThrows(ResourceNotFoundException.class, () -> service.withdraw(r.id(), null, "emp2"));
        employee();
        assertEquals("WITHDRAWN", service.withdraw(r.id(), " not needed ", "emp").status());
        assertThrows(InvalidStatusException.class, () -> service.withdraw(r.id(), null, "emp"));
        manager();
        assertThrows(InvalidStatusException.class, () -> service.approve(r.id(), "pm"));
    }

    @Test
    void cancellingGivesTheMoneyBackAndNeedsAReason() {
        PurchaseResponse r = approved("60000");
        assertMoney("60000", spent());
        assertEquals("reason", assertThrows(FieldValidationException.class, () -> service.cancel(r.id(), " ")).getField());
        service.markOrdered(r.id(), "PO-1");
        assertEquals("CANCELLED", service.cancel(r.id(), "Vendor cannot supply").status());
        assertMoney("0", spent());
        assertThrows(InvalidStatusException.class, () -> service.markDelivered(r.id()));
        assertEquals("APPROVED", approved("90000").status());
    }

    @Test
    void thePricePaidReplacesTheEstimateAndMustFitTheBudget() {
        PurchaseResponse a = approved("40000");
        approved("50000");
        manager();
        assertThrows(ConflictException.class, () -> service.markOrdered(a.id(), "PO-1", new BigDecimal("50000.01")));
        assertEquals("APPROVED", requests.findById(a.id()).orElseThrow().getStatus().name());
        PurchaseResponse ordered = service.markOrdered(a.id(), "PO-1", new BigDecimal("50000"));
        assertMoney("50000", ordered.actualTotal());
        assertMoney("100000", spent());
    }

    @Test
    void aLowerPriceFreesBudget() {
        PurchaseResponse a = approved("40000");
        manager();
        service.markOrdered(a.id(), null, new BigDecimal("30000"));
        assertMoney("30000", spent());
        assertMoney("30000", service.dashboard().spendByCategory().get(0).amount());
    }

    @Test
    void theRequesterConfirmsReceiptAndTheHistorySaysWhoDidWhat() {
        PurchaseResponse r = approved("100");
        employee();
        assertThrows(InvalidStatusException.class, () -> service.received(r.id(), "emp"));
        manager();
        service.markOrdered(r.id(), "PO-9", new BigDecimal("90"));
        employee();
        assertEquals("DELIVERED", service.received(r.id(), "emp").status());
        var events = service.myRequest(r.id(), "emp").events();
        assertEquals(List.of("SUBMITTED", "APPROVED", "ORDERED", "DELIVERED"), events.stream().map(e -> e.type()).toList());
        assertEquals("Employee One", events.get(3).actorName());
        assertTrue(events.get(2).note().contains("PO-9") && events.get(2).note().contains("₹90.00"), events.get(2).note());
        as("emp2", Role.EMPLOYEE);
        assertThrows(ResourceNotFoundException.class, () -> service.myRequest(r.id(), "emp2"));
    }

    @Test
    void listsArePagedSearchedByNumberAndOwnUnfinishedOnesAreShown() {
        PurchaseResponse first = submit("100");
        submit("200");
        PurchaseResponse gone = submit("300");
        service.withdraw(gone.id(), null, "emp");
        assertEquals(2, service.myRequests("emp", null, null, null, 0, 2).size());
        assertEquals(1, service.myRequests("emp", null, null, null, 1, 2).size());
        assertEquals(first.id(), service.myRequests("emp", null, null, first.number()).get(0).id());
        assertEquals(0, service.myRequests("emp", null, null, "100%").size());
        assertEquals(2, service.similar("emp", "hardware").count());
        assertThrows(FieldValidationException.class, () -> service.myRequests("emp", null, null, null, 0, 101));
    }

    /** Runs the two jobs at once and returns how many succeeded; a refusal is the only expected failure. */
    private static int race(Runnable first, Runnable second) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            int won = 0;
            for (Future<Boolean> f : pool.invokeAll(List.of(job(first), job(second)))) {
                won += f.get() ? 1 : 0;
            }
            return won;
        } finally {
            pool.shutdownNow();
        }
    }

    private static Callable<Boolean> job(Runnable run) {
        return () -> {
            try {
                run.run();
                return true;
            } catch (InvalidStatusException | ConflictException refused) {
                return false;
            } finally {
                SecurityContextHolder.clearContext();
            }
        };
    }

    @Test
    void withdrawingAndApprovingAtOnceHasOneWinner() throws Exception {
        for (int i = 0; i < 5; i++) {
            PurchaseResponse r = submit("10");
            assertEquals(1, race(() -> {
                employee();
                service.withdraw(r.id(), null, "emp");
            }, () -> {
                manager();
                service.approve(r.id(), "pm");
            }));
        }
    }

    @Test
    void aHigherPriceAndANewApprovalCannotBothTakeTheLastOfTheBudget() throws Exception {
        PurchaseResponse a = approved("40000");
        PurchaseResponse b = submit("50000");
        assertEquals(1, race(() -> {
            manager();
            service.markOrdered(a.id(), null, new BigDecimal("60000"));
        }, () -> {
            manager();
            service.approve(b.id(), "pm");
        }));
        assertTrue(spent().compareTo(new BigDecimal("100000")) <= 0);
    }
}
