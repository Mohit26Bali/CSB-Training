package com.hackathon.warranty.service;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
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

import com.hackathon.warranty.dto.ClaimActions;
import com.hackathon.warranty.dto.ClaimDetail;
import com.hackathon.warranty.dto.ClaimRequest;
import com.hackathon.warranty.dto.ClaimResponse;
import com.hackathon.warranty.dto.ProductRequest;
import com.hackathon.warranty.dto.ProductResponse;
import com.hackathon.warranty.entity.ClaimStatus;
import com.hackathon.warranty.entity.Role;
import com.hackathon.warranty.entity.User;
import com.hackathon.warranty.exception.ConflictException;
import com.hackathon.warranty.exception.FieldValidationException;
import com.hackathon.warranty.exception.InvalidStatusException;
import com.hackathon.warranty.exception.ResourceNotFoundException;
import com.hackathon.warranty.repo.ClaimRepository;
import com.hackathon.warranty.repo.ProductRepository;
import com.hackathon.warranty.repo.UserRepository;

/** Proof of purchase, questions and messages, withdrawing, corrections, product removal, history and paging. */
@SpringBootTest
@ActiveProfiles("test")
class ClaimLifecycleTest {

    private static final byte[] PDF = "%PDF-1.4 receipt".getBytes(StandardCharsets.US_ASCII);

    @Autowired ProductService products;
    @Autowired ClaimService claims;
    @Autowired ProductRepository productRepo;
    @Autowired ClaimRepository claimRepo;
    @Autowired UserRepository users;

    @BeforeEach
    void setUp() {
        claimRepo.deleteAll();
        productRepo.deleteAll();
        users.deleteAll();
        users.save(new User("agent", "x", "Agent One", Role.SERVICE_AGENT));
        users.save(new User("cust1", "x", "Customer One", Role.CUSTOMER));
        users.save(new User("cust2", "x", "Customer Two", Role.CUSTOMER));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static void as(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                username, null, AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    private static void agent() {
        as("agent", Role.SERVICE_AGENT);
    }

    private static void customer() {
        as("cust1", Role.CUSTOMER);
    }

    private static ProductRequest phone(String serial) {
        return new ProductRequest("Phone", "Acme", "MOBILE", serial, LocalDate.now().minusMonths(2), 12);
    }

    private ProductResponse register(String serial) {
        customer();
        return products.register("cust1", phone(serial));
    }

    private ClaimResponse file(Long productId) {
        customer();
        return claims.file("cust1", new ClaimRequest(productId, "It stopped working", null));
    }

    private static String field(Runnable run) {
        return assertThrows(FieldValidationException.class, run::run).getField();
    }

    @Test
    void approvalWaitsForProofOfPurchaseAndOnlyRealPdfsAndPicturesAreTaken() {
        ProductResponse p = register("SN-100");
        ClaimResponse c = file(p.id());
        agent();
        assertThrows(ConflictException.class, () -> claims.approve(c.id(), "agent"));
        customer();
        assertEquals("file", field(() -> products.uploadReceipt(p.id(), "cust1", "a.pdf", "MZ".getBytes(StandardCharsets.US_ASCII))));
        assertEquals("file", field(() -> products.uploadReceipt(p.id(), "cust1", "a.pdf", new byte[ProductService.MAX_RECEIPT_BYTES + 1])));
        assertEquals("My_bill.pdf", products.uploadReceipt(p.id(), "cust1", "My/bill.exe", PDF).receiptFile());
        assertArrayEquals(PDF, products.myReceipt(p.id(), "cust1").data());
        as("cust2", Role.CUSTOMER);
        assertThrows(ResourceNotFoundException.class, () -> products.myReceipt(p.id(), "cust2"));
        agent();
        assertEquals("application/pdf", products.anyReceipt(p.id()).contentType());
        assertEquals("APPROVED", claims.approve(c.id(), "agent").status());
        customer();
        assertThrows(ConflictException.class, () -> products.uploadReceipt(p.id(), "cust1", "b.pdf", PDF));
    }

    @Test
    void aQuestionPausesTheClaimUntilTheCustomerReplies() {
        ClaimResponse c = file(register("SN-101").id());
        agent();
        assertEquals("text", field(() -> claims.requestInfo(c.id(), " ")));
        assertEquals("NEEDS_INFO", claims.requestInfo(c.id(), "When did it start?").status());
        assertThrows(InvalidStatusException.class, () -> claims.approve(c.id(), "agent"));
        customer();
        assertEquals("PENDING", claims.customerMessage(c.id(), "Yesterday", "cust1").status());
        ClaimDetail seen = claims.myClaim(c.id(), "cust1");
        assertEquals(List.of("FILED", "INFO_REQUESTED", "MESSAGE"), seen.events().stream().map(e -> e.type()).toList());
        assertEquals("Agent One", seen.events().get(1).actorName());
        assertTrue(seen.events().get(1).byAgent());
        as("cust2", Role.CUSTOMER);
        assertThrows(ResourceNotFoundException.class, () -> claims.myClaim(c.id(), "cust2"));
        assertThrows(ResourceNotFoundException.class, () -> claims.customerMessage(c.id(), "hi", "cust2"));
    }

    @Test
    void anUndecidedClaimCanBeWithdrawnAndTheProductClaimedAgain() {
        Long product = register("SN-102").id();
        ClaimResponse c = file(product);
        assertEquals("WITHDRAWN", claims.withdraw(c.id(), "Works again", "cust1").status());
        assertThrows(InvalidStatusException.class, () -> claims.withdraw(c.id(), null, "cust1"));
        agent();
        assertThrows(InvalidStatusException.class, () -> claims.agentMessage(c.id(), "hello"));
        ClaimResponse again = file(product);
        agent();
        ClaimDetail detail = claims.anyClaim(again.id());
        assertEquals(c.id(), detail.earlierClaims().get(0).id());
    }

    @Test
    void agentsCorrectThePriorityAndTheWarrantyAndItIsRecorded() {
        ClaimResponse c = file(register("SN-103").id());
        agent();
        assertEquals("HIGH", claims.changePriority(c.id(), "high").priority());
        assertEquals("note", field(() -> claims.correctWarranty(c.id(), new ClaimActions.Warranty(LocalDate.now(), 12, " "))));
        ClaimResponse fixed = claims.correctWarranty(c.id(), new ClaimActions.Warranty(LocalDate.now().minusMonths(5), 6, "Per the invoice"));
        assertEquals(6, fixed.warrantyMonths());
        assertEquals(LocalDate.now().minusMonths(5), fixed.purchaseDate());
        List<String> types = claims.anyClaim(c.id()).events().stream().map(e -> e.type()).toList();
        assertEquals(List.of("FILED", "PRIORITY_CHANGED", "WARRANTY_CORRECTED"), types);
    }

    @Test
    void theCustomerSeesNamesNotSignInNames() {
        ProductResponse p = register("SN-104");
        products.uploadReceipt(p.id(), "cust1", "r.pdf", PDF);
        ClaimResponse c = file(p.id());
        agent();
        assertEquals("agent", claims.approve(c.id(), "agent").decidedBy());
        claims.startRepair(c.id());
        assertEquals("REPLACED", claims.complete(c.id(), "replaced", "New unit").outcome());
        customer();
        ClaimResponse mine = claims.myClaims("cust1", null).get(0);
        assertNull(mine.decidedBy());
        assertEquals("Agent One", mine.decidedByName());
    }

    @Test
    void aProductCanBeEditedOrRemovedOnlyWhileNothingWasClaimedOnIt() {
        ProductResponse free = register("SN-105");
        assertEquals("SN-106", products.update(free.id(), "cust1", phone("sn-106")).serialNumber());
        register("SN-107");
        assertEquals("serialNumber", field(() -> products.update(free.id(), "cust1", phone("SN-107"))));
        as("cust2", Role.CUSTOMER);
        assertThrows(ResourceNotFoundException.class, () -> products.delete(free.id(), "cust2"));
        agent();
        assertEquals(true, products.bySerial(" sn-106 ").get("removable"));
        products.release(free.id());
        assertThrows(ResourceNotFoundException.class, () -> products.bySerial("SN-106"));

        ProductResponse claimed = register("SN-108");
        file(claimed.id());
        assertThrows(ConflictException.class, () -> products.delete(claimed.id(), "cust1"));
        assertFalse(products.myProducts("cust1", "SN-108").get(0).editable());
        agent();
        assertThrows(ConflictException.class, () -> products.release(claimed.id()));
    }

    @Test
    void listsArePagedSearchedByNumberAndCounted() {
        ClaimResponse first = file(register("SN-110").id());
        file(register("SN-111").id());
        file(register("SN-112").id());
        assertEquals(2, claims.myClaims("cust1", null, null, 0, 2).size());
        assertEquals(1, claims.myClaims("cust1", null, null, 1, 2).size());
        assertEquals(first.id(), claims.myClaims("cust1", null, first.number(), null, null).get(0).id());
        assertEquals(0, claims.myClaims("cust1", null, "100%", null, null).size());
        assertEquals(2, products.myProducts("cust1", null, 0, 2).size());
        assertEquals(3, claims.mySummary("cust1").stream().filter(s -> s.status().equals("PENDING")).findFirst().orElseThrow().count());
        agent();
        assertEquals(1, claims.list(ClaimStatus.PENDING, null, null, 0, 1).size());
    }

    @Test
    void withdrawingAndRejectingAtOnceHasOneWinner() throws Exception {
        for (int i = 0; i < 4; i++) {
            ClaimResponse c = file(register("RACE-" + i).id());
            ExecutorService pool = Executors.newFixedThreadPool(2);
            try {
                int won = 0;
                for (Future<Boolean> f : pool.invokeAll(List.of(
                        attempt(() -> {
                            customer();
                            claims.withdraw(c.id(), null, "cust1");
                        }),
                        attempt(() -> {
                            agent();
                            claims.reject(c.id(), "agent", "No");
                        })))) {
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
