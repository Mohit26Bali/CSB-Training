package com.hackathon.asset.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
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

import com.hackathon.asset.config.EventBackfill;
import com.hackathon.asset.dto.AcceptBody;
import com.hackathon.asset.dto.AssetBody;
import com.hackathon.asset.dto.AssignBody;
import com.hackathon.asset.dto.AssignmentResponse;
import com.hackathon.asset.dto.EventResponse;
import com.hackathon.asset.dto.TransferBody;
import com.hackathon.asset.entity.Asset;
import com.hackathon.asset.entity.AssetCategory;
import com.hackathon.asset.entity.AssetCondition;
import com.hackathon.asset.entity.AssetStatus;
import com.hackathon.asset.entity.Assignment;
import com.hackathon.asset.entity.AssignmentStatus;
import com.hackathon.asset.entity.Role;
import com.hackathon.asset.entity.User;
import com.hackathon.asset.exception.BusinessRuleException;
import com.hackathon.asset.exception.ConflictException;
import com.hackathon.asset.exception.FieldValidationException;
import com.hackathon.asset.exception.ForbiddenActionException;
import com.hackathon.asset.exception.InvalidStatusException;
import com.hackathon.asset.repo.AssetEventRepository;
import com.hackathon.asset.repo.AssetRepository;
import com.hackathon.asset.repo.AssignmentRepository;
import com.hackathon.asset.repo.UserRepository;

/** Lost and found, check-in without a request, cancel, transfer, due dates, withdrawing, poor condition, leavers, the log and paging. */
@SpringBootTest
@ActiveProfiles("test")
class AssetMovementsTest {

    @Autowired AssetService service;
    @Autowired AssetRepository assets;
    @Autowired AssignmentRepository assignments;
    @Autowired AssetEventRepository events;
    @Autowired UserRepository users;
    @Autowired EventBackfill backfill;

    Asset laptop;
    Asset monitor;

    @BeforeEach
    void setUp() {
        events.deleteAll();
        assignments.deleteAll();
        assets.deleteAll();
        users.deleteAll();
        users.save(new User("admin", "x", "Asset Admin", Role.ASSET_ADMIN));
        for (int i = 1; i <= 4; i++) {
            users.save(new User("e" + i, "x", "Employee " + i, Role.EMPLOYEE));
        }
        laptop = asset("LT-1001", AssetCondition.GOOD);
        monitor = asset("MN-1001", AssetCondition.GOOD);
        admin();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    Asset asset(String tag, AssetCondition condition) {
        return assets.save(new Asset(tag, "SN-" + tag, "Thing " + tag, AssetCategory.LAPTOP, "Dell", null, LocalDate.now().minusDays(100),
                new BigDecimal("1000.00"), condition, null));
    }

    static void login(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "x",
                AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    static void admin() {
        login("admin", Role.ASSET_ADMIN);
    }

    AssignmentResponse assign(Asset a, String employee) {
        admin();
        return service.assign("admin", a.getId(), new AssignBody(employee, null, null));
    }

    AssetStatus statusOf(Asset a) {
        return assets.findById(a.getId()).orElseThrow().getStatus();
    }

    List<String> types(Asset a) {
        admin();
        return service.events(a.getId(), null, null).stream().map(EventResponse::type).toList();
    }

    Long userId(String username) {
        return users.findByUsername(username).orElseThrow().getId();
    }

    @Test
    void aLostAssetEndsTheAssignmentAndCanBeFoundAgain() {
        AssignmentResponse a = assign(laptop, "e1");
        assertThrows(InvalidStatusException.class, () -> service.changeStatus(monitor.getId(), AssetStatus.LOST));
        assertEquals("LOST", service.markLost("admin", laptop.getId(), "Left on a train").status());
        assertEquals("LOST", service.history(laptop.getId()).get(0).status());
        login("e1", Role.EMPLOYEE);
        assertTrue(service.myAssets("e1").isEmpty());
        assertEquals("LOST", service.myHistory("e1").get(0).status());
        assertThrows(InvalidStatusException.class, () -> service.requestReturn("e1", a.id(), null));
        admin();
        assertThrows(InvalidStatusException.class, () -> service.markLost("admin", laptop.getId(), null));
        assertThrows(InvalidStatusException.class, () -> service.changeStatus(laptop.getId(), AssetStatus.AVAILABLE));
        assertThrows(InvalidStatusException.class, () -> service.assign("admin", laptop.getId(), new AssignBody("e2", null, null)));
        assertEquals(1, service.dashboard().lost());
        assertEquals("AVAILABLE", service.markFound("admin", laptop.getId(), null).status());
        assertThrows(InvalidStatusException.class, () -> service.markFound("admin", laptop.getId(), null));
        assertEquals(List.of("FOUND", "LOST", "ASSIGNED"), types(laptop));
        service.markLost("admin", laptop.getId(), null);
        assertEquals("RETIRED", service.changeStatus(laptop.getId(), AssetStatus.RETIRED).status());
    }

    @Test
    void anAdminCanCheckInWithoutAReturnRequestAndSendItToRepair() {
        AssignmentResponse a = assign(laptop, "e1");
        AssignmentResponse done = service.accept("admin", a.id(), new AcceptBody(AssetCondition.POOR, "Cracked", true));
        assertEquals("RETURNED", done.status());
        assertTrue(done.directCheckIn());
        assertEquals(AssetStatus.IN_REPAIR, statusOf(laptop));
        assertThrows(InvalidStatusException.class, () -> service.accept("admin", a.id(), new AcceptBody(AssetCondition.GOOD, null)));
        assertTrue(service.events(laptop.getId(), null, null).get(0).detail().contains("without a return request"));
    }

    @Test
    void aPoorAssetNeedsAConfirmationToBeHandedOut() {
        Asset poor = asset("LT-1002", AssetCondition.POOR);
        ConflictException e = assertThrows(ConflictException.class, () -> service.assign("admin", poor.getId(), new AssignBody("e1", null, null)));
        assertTrue(e.getMessage().contains("Confirm to assign anyway"));
        assertEquals(AssetStatus.AVAILABLE, statusOf(poor));
        assertEquals("ASSIGNED", service.assign("admin", poor.getId(), new AssignBody("e1", null, null, true)).status());
    }

    @Test
    void aMistakeCanBeCancelledOnlyWhileRecent() {
        AssignmentResponse a = assign(laptop, "e1");
        assertTrue(a.canCancel());
        assertEquals("CANCELLED", service.cancel("admin", a.id(), "Wrong person").status());
        assertEquals(AssetStatus.AVAILABLE, statusOf(laptop));
        assertThrows(InvalidStatusException.class, () -> service.cancel("admin", a.id(), null));

        Assignment old = new Assignment(monitor, users.findByUsername("e1").orElseThrow(), "admin", null, null, LocalDateTime.now().minusDays(3));
        monitor.setStatus(AssetStatus.ASSIGNED);
        assets.save(monitor);
        Long oldId = assignments.save(old).getId();
        assertThrows(BusinessRuleException.class, () -> service.cancel("admin", oldId, null));
    }

    @Test
    void transferringKeepsBothHoldersInTheHistory() {
        AssignmentResponse a = assign(laptop, "e1");
        assertThrows(FieldValidationException.class, () -> service.transfer("admin", a.id(), new TransferBody("e1", null, null)));
        AssignmentResponse b = service.transfer("admin", a.id(), new TransferBody("e2", null, "Team change"));
        assertEquals("e2", b.employeeUsername());
        assertEquals(AssetStatus.ASSIGNED, statusOf(laptop));
        assertEquals(List.of("ASSIGNED", "TRANSFERRED"), service.history(laptop.getId()).stream().map(AssignmentResponse::status).toList());
        assertThrows(InvalidStatusException.class, () -> service.transfer("admin", a.id(), new TransferBody("e3", null, null)));
        assertEquals(List.of("TRANSFERRED", "ASSIGNED"), types(laptop));
    }

    @Test
    void theNewHolderOfATransferNeedsRoom() {
        for (int i = 0; i < 5; i++) {
            assign(asset("AC-200" + i, AssetCondition.GOOD), "e2");
        }
        AssignmentResponse a = assign(laptop, "e1");
        assertThrows(BusinessRuleException.class, () -> service.transfer("admin", a.id(), new TransferBody("e2", null, null)));
        assertEquals("ASSIGNED", service.history(laptop.getId()).get(0).status());
    }

    @Test
    void dueDatesCanBeMovedWithinTheLongestLoan() {
        AssignmentResponse a = assign(laptop, "e1");
        LocalDate next = LocalDate.now().plusDays(30);
        assertEquals(next, service.changeDueDate("admin", a.id(), next).dueDate());
        assertThrows(FieldValidationException.class, () -> service.changeDueDate("admin", a.id(), LocalDate.now()));
        assertThrows(FieldValidationException.class, () -> service.changeDueDate("admin", a.id(), LocalDate.now().plusDays(400)));
        assertThrows(FieldValidationException.class, () -> service.assign("admin", monitor.getId(), new AssignBody("e1", LocalDate.of(2099, 1, 1), null)));
        assertEquals("DUE_DATE_CHANGED", types(laptop).get(0));
    }

    @Test
    void anEmployeeCanWithdrawTheirOwnReturnRequestOnce() {
        AssignmentResponse a = assign(laptop, "e1");
        login("e1", Role.EMPLOYEE);
        assertThrows(InvalidStatusException.class, () -> service.withdrawReturn("e1", a.id()));
        service.requestReturn("e1", a.id(), "Bye");
        login("e2", Role.EMPLOYEE);
        assertThrows(ForbiddenActionException.class, () -> service.withdrawReturn("e2", a.id()));
        login("e1", Role.EMPLOYEE);
        AssignmentResponse back = service.withdrawReturn("e1", a.id());
        assertEquals("ASSIGNED", back.status());
        assertEquals(null, back.returnNote());
        assertEquals(AssetStatus.ASSIGNED, statusOf(laptop));
    }

    @Test
    void anEditIsLoggedWithOldAndNewValues() {
        AssetBody same = new AssetBody("LT-1001", "SN-LT-1001", "Thing LT-1001", AssetCategory.LAPTOP, "Dell", null, laptop.getPurchaseDate(),
                new BigDecimal("1000"), AssetCondition.GOOD, null);
        service.updateAsset(laptop.getId(), same);
        assertTrue(types(laptop).isEmpty(), "nothing changed, nothing logged");
        service.updateAsset(laptop.getId(), new AssetBody("LT-1001", "SN-LT-1001", "Thing LT-1001", AssetCategory.LAPTOP, "Dell", null,
                laptop.getPurchaseDate(), new BigDecimal("900"), AssetCondition.FAIR, null));
        EventResponse e = service.events(laptop.getId(), null, null).get(0);
        assertEquals("EDITED", e.type());
        assertEquals("admin", e.actor());
        assertTrue(e.detail().contains("price 1000 → 900"), e.detail());
        assertTrue(e.detail().contains("condition good → fair"), e.detail());
    }

    @Test
    void leaversAreListedAndTheirKitCanBeAskedBack() {
        assign(laptop, "e1");
        assign(monitor, "e1");
        assertTrue(service.employees("leavers", null, null, null).isEmpty());
        assertFalse(service.setEmployeeActive(userId("e1"), false).enabled());
        assertEquals(List.of("e1"), service.employees("leavers", null, null, null).stream().map(r -> r.username()).toList());
        assertEquals(3, service.employees(null).size());
        assertEquals(1, service.dashboard().leaversHolding());
        assertThrows(FieldValidationException.class, () -> service.assign("admin", asset("AC-1001", AssetCondition.GOOD).getId(), new AssignBody("e1", null, null)));
        assertEquals(2, service.collect("admin", userId("e1")).size());
        assertTrue(service.collect("admin", userId("e1")).isEmpty(), "already asked back");
        assertEquals(AssetStatus.RETURN_REQUESTED, statusOf(laptop));
    }

    @Test
    void theRegisterAndQueueArePagedSortedAndSearchedInTheDatabase() {
        assign(laptop, "e1");
        assign(monitor, "e2");
        assertEquals(List.of("LT-1001"), service.assets(null, null, null, "tag", 0, 1).stream().map(r -> r.assetTag()).toList());
        assertEquals(List.of("MN-1001"), service.assets(null, null, null, "tag", 1, 1).stream().map(r -> r.assetTag()).toList());
        assertEquals(List.of("MN-1001"), service.assets(null, null, "mn 1001", null, null, null).stream().map(r -> r.assetTag()).toList());
        assertEquals(List.of("LT-1001"), service.assets(null, null, "employee 1", null, null, null).stream().map(r -> r.assetTag()).toList());
        assertEquals(0, service.assets(null, null, "%", null, null, null).size(), "a wildcard is searched as written");
        assertEquals(1, service.openAssignments(null, false, "e2", 0, 10).size());
        assertEquals(1, service.openAssignments(null, false, null, 0, 1).size());
        assertEquals(0, service.openAssignments(null, true, null, null, null).size());
        assertThrows(FieldValidationException.class, () -> service.assets(null, null, null, "colour", null, null));
        assertThrows(FieldValidationException.class, () -> service.assets(null, null, null, null, 0, 500));
        assertEquals(2L, service.counts().byStatus().get("ASSIGNED"));
    }

    @Test
    void anOldAssetGetsItsLogRebuiltFromTheAssignments() throws Exception {
        Assignment a = new Assignment(laptop, users.findByUsername("e1").orElseThrow(), "admin", null, null, LocalDateTime.now().minusDays(9));
        a.accept("admin", AssetCondition.GOOD, null, LocalDateTime.now().minusDays(2));
        assignments.save(a);
        backfill.run(new DefaultApplicationArguments());
        backfill.run(new DefaultApplicationArguments());
        assertEquals(List.of("CHECKED_IN", "ASSIGNED", "REGISTERED"), types(laptop));
    }

    // ---------- parallel ----------

    private static <T> List<Boolean> together(List<Callable<T>> work) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(work.size());
        CyclicBarrier start = new CyclicBarrier(work.size());
        List<Future<Boolean>> results = new ArrayList<>();
        for (Callable<T> w : work) {
            results.add(pool.submit(() -> {
                admin();
                start.await();
                try {
                    w.call();
                    return true;
                } catch (InvalidStatusException | BusinessRuleException e) {
                    return false;
                } finally {
                    SecurityContextHolder.clearContext();
                }
            }));
        }
        List<Boolean> out = new ArrayList<>();
        for (Future<Boolean> f : results) {
            out.add(f.get());
        }
        pool.shutdown();
        return out;
    }

    @Test
    void aTransferAndACheckInOfTheSameAssignmentCannotBothHappen() throws Exception {
        for (int round = 0; round < 15; round++) {
            Asset a = asset("TR-" + (3000 + round), AssetCondition.GOOD);
            AssignmentResponse held = assign(a, "e1");
            Callable<Object> transfer = () -> service.transfer("admin", held.id(), new TransferBody("e2", null, null));
            Callable<Object> checkIn = () -> service.accept("admin", held.id(), new AcceptBody(AssetCondition.GOOD, null));
            List<Boolean> won = together(List.of(transfer, checkIn));
            assertEquals(1, won.stream().filter(Boolean::booleanValue).count(), "round " + round);
            long open = assignments.countOpen(userId("e2"), List.of(AssignmentStatus.ASSIGNED));
            admin();
            if (open > 0) {
                service.accept("admin", service.history(a.getId()).get(0).id(), new AcceptBody(AssetCondition.GOOD, null));
            }
            assertEquals(AssetStatus.AVAILABLE, statusOf(a), "round " + round);
        }
    }

    @Test
    void lostAndCheckInRaceLeavesOneConsistentRecord() throws Exception {
        for (int round = 0; round < 15; round++) {
            Asset a = asset("LS-" + (3000 + round), AssetCondition.GOOD);
            AssignmentResponse held = assign(a, "e3");
            Callable<Object> lost = () -> service.markLost("admin", a.getId(), null);
            Callable<Object> checkIn = () -> service.accept("admin", held.id(), new AcceptBody(AssetCondition.GOOD, null));
            together(List.of(lost, checkIn));
            admin();
            AssetStatus status = statusOf(a);
            AssignmentResponse row = service.history(a.getId()).get(0);
            // lost after check-in is allowed (the asset can still go missing), but a held-and-lost mismatch is not
            assertTrue(status == AssetStatus.LOST || status == AssetStatus.AVAILABLE, "round " + round + " " + status);
            assertTrue(row.status().equals("LOST") ? status == AssetStatus.LOST : row.status().equals("RETURNED"), "round " + round + " " + row.status());
        }
    }
}
