package com.hackathon.parking.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.parking.dto.AllocationResponse;
import com.hackathon.parking.dto.AskBody;
import com.hackathon.parking.dto.ParkingDashboard;
import com.hackathon.parking.dto.RequestResponse;
import com.hackathon.parking.dto.SlotBody;
import com.hackathon.parking.dto.SlotResponse;
import com.hackathon.parking.entity.ParkingSlot;
import com.hackathon.parking.entity.RequestStatus;
import com.hackathon.parking.entity.Role;
import com.hackathon.parking.entity.SlotStatus;
import com.hackathon.parking.entity.User;
import com.hackathon.parking.exception.BusinessRuleException;
import com.hackathon.parking.exception.ConflictException;
import com.hackathon.parking.exception.FieldValidationException;
import com.hackathon.parking.exception.InvalidStatusException;
import com.hackathon.parking.exception.ResourceNotFoundException;
import com.hackathon.parking.repo.ParkingAllocationRepository;
import com.hackathon.parking.repo.ParkingRequestRepository;
import com.hackathon.parking.repo.SlotRepository;
import com.hackathon.parking.repo.UserRepository;

/** The rules added in the Parking hardening: locked slots, reserved bays, the queue, moves, history and paging. */
@SpringBootTest
@ActiveProfiles("test")
class ParkingRulesTest {

    @Autowired ParkingService parking;
    @Autowired SlotRepository slots;
    @Autowired ParkingRequestRepository requests;
    @Autowired ParkingAllocationRepository allocations;
    @Autowired UserRepository users;

    ParkingSlot a1;
    ParkingSlot a2;
    ParkingSlot b1;
    ParkingSlot reserved;
    ParkingSlot closed;

    @BeforeEach
    void setUp() {
        allocations.deleteAll();
        requests.deleteAll();
        slots.deleteAll();
        users.deleteAll();
        users.save(new User("admin", "x", "Admin", Role.PARKING_ADMIN));
        for (int i = 1; i <= 6; i++) {
            users.save(new User("e" + i, "x", "Employee " + i, Role.EMPLOYEE));
        }
        a1 = slots.save(new ParkingSlot("F1-01", 1, SlotStatus.AVAILABLE));
        a2 = slots.save(new ParkingSlot("F1-02", 1, SlotStatus.AVAILABLE));
        b1 = slots.save(new ParkingSlot("F2-01", 2, SlotStatus.AVAILABLE));
        reserved = slots.save(new ParkingSlot("F1-03", 1, SlotStatus.RESERVED));
        closed = slots.save(new ParkingSlot("F1-04", 1, SlotStatus.MAINTENANCE));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    static void loginAs(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "x",
                AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    RequestResponse ask(String employee, String vehicle, Integer floor) {
        loginAs(employee, Role.EMPLOYEE);
        return parking.ask(employee, new AskBody(vehicle, floor, null));
    }

    RequestResponse ask(String employee, String vehicle) {
        return ask(employee, vehicle, null);
    }

    RequestResponse approve(RequestResponse request, ParkingSlot slot) {
        loginAs("admin", Role.PARKING_ADMIN);
        return parking.approve(request.id(), slot.getId(), "admin");
    }

    SlotBody body(ParkingSlot s, String code, int floor, String status) {
        return new SlotBody(code == null ? s.getCode() : code, floor, status);
    }

    Long allocationOf(String employee) {
        return allocations.findByEmployeeAndReleasedAtIsNull(users.findByUsername(employee).orElseThrow()).orElseThrow().getId();
    }

    // ---------- a slot in use ----------

    @Test
    void aSlotInUseKeepsItsCodeFloorAndStatusUntilReleased() {
        approve(ask("e1", "MH12AB1234"), a1);
        loginAs("admin", Role.PARKING_ADMIN);
        FieldValidationException floor = assertThrows(FieldValidationException.class, () -> parking.updateSlot(a1.getId(), body(a1, null, 2, "available")));
        assertEquals("floor", floor.getField());
        assertTrue(floor.getMessage().contains("Employee 1"));
        FieldValidationException code = assertThrows(FieldValidationException.class, () -> parking.updateSlot(a1.getId(), body(a1, "F9-99", 1, "available")));
        assertEquals("code", code.getField());
        assertThrows(BusinessRuleException.class, () -> parking.updateSlot(a1.getId(), body(a1, null, 1, "reserved")));
        // nothing else is locked: the same values go through, and so does leaving the status out
        assertTrue(parking.updateSlot(a1.getId(), body(a1, null, 1, null)).occupied());

        parking.release(allocationOf("e1"), "admin");
        SlotResponse moved = parking.updateSlot(a1.getId(), body(a1, "F9-99", 3, "available"));
        assertEquals(3, moved.floor());
        assertEquals("F9-99", moved.code());
    }

    // ---------- the vehicle and the floor ----------

    @Test
    void aVehicleCanBeOnOnlyOnePendingRequest() {
        ask("e1", "MH12AB1234");
        ConflictException ex = assertThrows(ConflictException.class, () -> ask("e2", "mh 12-ab 1234"));
        assertTrue(ex.getMessage().contains("another employee's pending request"));
        // once the first is cancelled, the number is free again
        loginAs("e1", Role.EMPLOYEE);
        parking.cancel("e1", requests.findAll().get(0).getId());
        assertEquals("PENDING", ask("e2", "MH12AB1234").status());
    }

    @Test
    void aPreferredFloorMustHaveSlots() {
        FieldValidationException ex = assertThrows(FieldValidationException.class, () -> ask("e1", "MH12AB1234", 9));
        assertEquals("preferredFloor", ex.getField());
        assertTrue(ex.getMessage().contains("1, 2"));
        assertEquals(2, ask("e1", "MH12AB1234", 2).preferredFloor());
    }

    @Test
    void anotherFloorThanAskedForIsAllowedAndFlagged() {
        RequestResponse given = approve(ask("e1", "MH12AB1234", 2), a1);
        assertEquals("APPROVED", given.status());
        assertTrue(given.floorDiffers());
        assertEquals(1, given.slotFloor());
        assertFalse(approve(ask("e2", "MH14CD5678", 1), a2).floorDiffers());
        assertFalse(approve(ask("e3", "MH14CD9999", null), b1).floorDiffers()); // no preference, nothing to differ from
    }

    // ---------- reserved bays ----------

    @Test
    void aReservedBayNeedsConfirmationAndMaintenanceIsAlwaysRefused() {
        RequestResponse request = ask("e1", "MH12AB1234");
        loginAs("admin", Role.PARKING_ADMIN);
        BusinessRuleException refused = assertThrows(BusinessRuleException.class, () -> parking.approve(request.id(), reserved.getId(), "admin"));
        assertTrue(refused.getMessage().contains("reserved"));
        assertThrows(BusinessRuleException.class, () -> parking.approve(request.id(), closed.getId(), true, "admin"));
        RequestResponse given = parking.approve(request.id(), reserved.getId(), true, "admin");
        assertTrue(given.slotReserved());
        assertEquals("F1-03", given.slotCode());
        loginAs("e1", Role.EMPLOYEE);
        assertEquals("RESERVED", parking.myAllocation("e1").slotStatus());
    }

    @Test
    void aHeldReservedBayStaysReservedAndTheDashboardStaysUnderOneHundred() {
        approve(ask("e1", "MH12AB1234"), a1);
        RequestResponse r = ask("e2", "MH14CD5678");
        loginAs("admin", Role.PARKING_ADMIN);
        parking.approve(r.id(), reserved.getId(), true, "admin");
        assertThrows(BusinessRuleException.class, () -> parking.updateSlot(reserved.getId(), body(reserved, null, 1, "maintenance")));
        ParkingDashboard d = parking.dashboard();
        assertEquals(5, d.slots());
        assertEquals(2, d.occupied());
        assertEquals(2, d.free()); // a2 and b1; the held reserved bay counts as usable
        assertEquals(50, d.occupancyPercent()); // 2 of 4 usable bays
        assertEquals(1, d.reservedInUse());
        assertEquals(0, d.reserved());
        assertEquals(1, d.maintenance());
        assertTrue(d.byFloor().stream().allMatch(f -> f.occupied() <= f.occupied() + f.free()));
    }

    @Test
    void theDashboardShowsTheOldestRequest() {
        loginAs("admin", Role.PARKING_ADMIN);
        assertNull(parking.dashboard().oldestPendingAt());
        RequestResponse first = ask("e1", "MH12AB1234");
        ask("e2", "MH14CD5678");
        loginAs("admin", Role.PARKING_ADMIN);
        assertEquals(first.createdAt(), parking.dashboard().oldestPendingAt());
        assertEquals(2, parking.dashboard().pendingRequests());
    }

    // ---------- the queue ----------

    @Test
    void approvingAheadOfTheQueueIsAllowedAndCountsWhoWasPassed() {
        RequestResponse first = ask("e1", "MH12AB1234");
        RequestResponse second = ask("e2", "MH14CD5678");
        RequestResponse third = ask("e3", "MH14CD9999");
        assertEquals(0, approve(first, a1).skippedAhead());
        assertEquals(1, approve(third, a2).skippedAhead());
        assertEquals(0, approve(second, b1).skippedAhead());
    }

    @Test
    void listsAreInQueueOrderAndPagedInSql() {
        for (int i = 1; i <= 5; i++) {
            ask("e" + i, "MH1" + i + "AB123" + i);
        }
        loginAs("admin", Role.PARKING_ADMIN);
        assertEquals(List.of(1, 2, 3, 4, 5), parking.allRequests(null).stream().map(RequestResponse::queuePosition).toList());
        List<RequestResponse> page = parking.allRequests(RequestStatus.PENDING, null, 1, 2);
        assertEquals(List.of("e3", "e4"), page.stream().map(RequestResponse::employeeUsername).toList());
        assertEquals(List.of(3, 4), page.stream().map(RequestResponse::queuePosition).toList());
        assertThrows(FieldValidationException.class, () -> parking.allRequests(null, null, 0, 0));
        assertThrows(FieldValidationException.class, () -> parking.allRequests(null, null, 0, 101));
        assertThrows(FieldValidationException.class, () -> parking.allRequests(null, null, -1, 5));
    }

    @Test
    void decidedRequestsComeAfterTheQueueNewestFirst() {
        RequestResponse a = ask("e1", "MH12AB1234");
        RequestResponse b = ask("e2", "MH14CD5678");
        ask("e3", "MH14CD9999");
        approve(a, a1);
        loginAs("admin", Role.PARKING_ADMIN);
        parking.reject(b.id(), "No space", "admin");
        assertEquals(List.of("e3", "e2", "e1"), parking.allRequests(null).stream().map(RequestResponse::employeeUsername).toList());
    }

    @Test
    void searchMatchesNameVehicleAndSlotAndTreatsWildcardsAsText() {
        approve(ask("e1", "MH12AB1234"), a1);
        ask("e2", "MH14CD5678");
        loginAs("admin", Role.PARKING_ADMIN);
        assertEquals(List.of("e1"), parking.allRequests(null, "f1-01", null, null).stream().map(RequestResponse::employeeUsername).toList());
        assertEquals(List.of("e2"), parking.allRequests(null, "mh14cd", null, null).stream().map(RequestResponse::employeeUsername).toList());
        assertEquals(List.of("e2"), parking.allRequests(null, "EMPLOYEE 2", null, null).stream().map(RequestResponse::employeeUsername).toList());
        assertTrue(parking.allRequests(null, "%", null, null).isEmpty());
        assertTrue(parking.allRequests(null, "_", null, null).isEmpty());
        assertEquals(2, parking.allRequests(null, "  ", null, null).size());
    }

    @Test
    void myRequestsAreNewestFirstAndCanBePaged() {
        loginAs("e1", Role.EMPLOYEE);
        RequestResponse one = parking.ask("e1", new AskBody("MH12AB1234", null, null));
        parking.cancel("e1", one.id());
        RequestResponse two = parking.ask("e1", new AskBody("MH12AB1234", null, null));
        assertEquals(List.of(two.id(), one.id()), parking.myRequests("e1").stream().map(RequestResponse::id).toList());
        assertEquals(List.of(one.id()), parking.myRequests("e1", 1, 1).stream().map(RequestResponse::id).toList());
    }

    // ---------- who did it, and why ----------

    @Test
    void cancellationKeepsWhoAndWhy() {
        RequestResponse r = ask("e1", "MH12AB1234");
        loginAs("e1", Role.EMPLOYEE);
        RequestResponse cancelled = parking.cancel("e1", r.id(), "  Moving to the bus  ");
        assertEquals("CANCELLED", cancelled.status());
        assertEquals("e1", cancelled.decidedBy());
        assertEquals("Moving to the bus", cancelled.decisionReason());
        assertNull(parking.cancel("e1", ask("e1", "MH12AB1234").id()).decisionReason());
    }

    @Test
    void releaseKeepsWhoAndWhy() {
        approve(ask("e1", "MH12AB1234"), a1);
        loginAs("admin", Role.PARKING_ADMIN);
        AllocationResponse left = parking.release(allocationOf("e1"), "admin", " Left the company ");
        assertEquals("admin", left.releasedBy());
        assertEquals("Left the company", left.releaseReason());
        assertFalse(left.active());
    }

    @Test
    void anEmployeeSeesTheirOwnHistoryNewestFirstAndOnlyTheirs() {
        approve(ask("e1", "MH12AB1234"), a1);
        loginAs("admin", Role.PARKING_ADMIN);
        parking.release(allocationOf("e1"), "admin");
        approve(ask("e1", "MH12AB1234"), a2);
        approve(ask("e2", "MH14CD5678"), b1);
        loginAs("e1", Role.EMPLOYEE);
        List<AllocationResponse> history = parking.myAllocations("e1", null, null);
        assertEquals(List.of("F1-02", "F1-01"), history.stream().map(AllocationResponse::slotCode).toList());
        assertTrue(history.get(0).active());
        assertFalse(history.get(1).active());
        assertEquals(1, parking.myAllocations("e1", 0, 1).size());
        assertEquals(List.of("F2-01"), parking.myAllocations("e2", null, null).stream().map(AllocationResponse::slotCode).toList());
    }

    // ---------- moving an employee ----------

    @Test
    void moveEndsTheOldAllocationAndStartsTheNewOneInOneStep() {
        approve(ask("e1", "MH12AB1234"), a1);
        Long before = allocationOf("e1");
        loginAs("admin", Role.PARKING_ADMIN);
        AllocationResponse moved = parking.move(before, b1.getId(), false, "admin", null);
        assertEquals("F2-01", moved.slotCode());
        assertEquals("F1-01", moved.movedFrom());
        assertEquals("MH12AB1234", moved.vehicleNumber());
        assertTrue(moved.active());
        AllocationResponse old = parking.allocations(false).stream().filter(a -> a.id().equals(before)).findFirst().orElseThrow();
        assertFalse(old.active());
        assertEquals("Moved to slot F2-01", old.releaseReason());
        assertEquals(1, parking.allocations(true).size());
        loginAs("e1", Role.EMPLOYEE);
        assertEquals("F2-01", parking.myAllocation("e1").slotCode());
        loginAs("admin", Role.PARKING_ADMIN);
        assertTrue(parking.freeSlots(1).stream().anyMatch(s -> s.code().equals("F1-01"))); // the old slot is free again
    }

    @Test
    void moveKeepsTheAdminsReason() {
        approve(ask("e1", "MH12AB1234"), a1);
        Long before = allocationOf("e1");
        loginAs("admin", Role.PARKING_ADMIN);
        parking.move(before, b1.getId(), false, "admin", "Closer to the lift");
        assertEquals("Closer to the lift", parking.allocations(false).stream().filter(a -> a.id().equals(before)).findFirst().orElseThrow().releaseReason());
    }

    @Test
    void aMoveThatCannotHappenChangesNothing() {
        approve(ask("e1", "MH12AB1234"), a1);
        approve(ask("e2", "MH14CD5678"), a2);
        Long id = allocationOf("e1");
        loginAs("admin", Role.PARKING_ADMIN);
        assertThrows(ConflictException.class, () -> parking.move(id, a2.getId(), false, "admin", null)); // taken
        assertThrows(BusinessRuleException.class, () -> parking.move(id, closed.getId(), true, "admin", null)); // maintenance
        assertThrows(BusinessRuleException.class, () -> parking.move(id, reserved.getId(), false, "admin", null)); // reserved, not confirmed
        assertEquals("slotId", assertThrows(FieldValidationException.class, () -> parking.move(id, a1.getId(), false, "admin", null)).getField());
        assertEquals("slotId", assertThrows(FieldValidationException.class, () -> parking.move(id, 999_999L, false, "admin", null)).getField());
        assertEquals(id, allocationOf("e1"));
        assertEquals(2, parking.allocations(true).size());
        // with the confirmation a reserved bay is fine
        assertEquals("F1-03", parking.move(id, reserved.getId(), true, "admin", null).slotCode());
    }

    @Test
    void anAllocationThatWasReleasedCannotBeMoved() {
        approve(ask("e1", "MH12AB1234"), a1);
        Long id = allocationOf("e1");
        loginAs("admin", Role.PARKING_ADMIN);
        parking.release(id, "admin");
        assertThrows(InvalidStatusException.class, () -> parking.move(id, b1.getId(), false, "admin", null));
        assertThrows(ResourceNotFoundException.class, () -> parking.move(999_999L, b1.getId(), false, "admin", null));
    }

    @Test
    void twoEmployeesMovedIntoTheLastSlotAtOnceLeaveOneInPlace() throws Exception {
        approve(ask("e1", "MH12AB1234"), a1);
        approve(ask("e2", "MH14CD5678"), a2);
        Long one = allocationOf("e1");
        Long two = allocationOf("e2");
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Boolean> x = pool.submit(() -> tryMoveTo(one, b1));
            Future<Boolean> y = pool.submit(() -> tryMoveTo(two, b1));
            assertEquals(1, (x.get() ? 1 : 0) + (y.get() ? 1 : 0));
        } finally {
            pool.shutdownNow();
        }
        assertEquals(2, allocations.findByReleasedAtIsNull().size());
    }

    @Test
    void twoMovesAcrossEachOtherDoNotDeadlock() throws Exception {
        approve(ask("e1", "MH12AB1234"), a1);
        approve(ask("e2", "MH14CD5678"), b1);
        Long one = allocationOf("e1");
        Long two = allocationOf("e2");
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Boolean> x = pool.submit(() -> tryMoveTo(one, b1));
            Future<Boolean> y = pool.submit(() -> tryMoveTo(two, a1));
            x.get(20, TimeUnit.SECONDS);
            y.get(20, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }
        assertEquals(2, allocations.findByReleasedAtIsNull().size());
    }

    private boolean tryMoveTo(Long allocationId, ParkingSlot target) {
        loginAs("admin", Role.PARKING_ADMIN);
        try {
            parking.move(allocationId, target.getId(), false, "admin", null);
            return true;
        } catch (ConflictException | InvalidStatusException ex) {
            return false;
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    // ---------- slot and allocation lists ----------

    @Test
    void slotListsFilterSearchAndPage() {
        approve(ask("e1", "MH12AB1234"), a1);
        loginAs("admin", Role.PARKING_ADMIN);
        assertEquals(List.of("F1-01", "F1-02", "F1-03", "F1-04", "F2-01"), codes(parking.allSlots(null, null, null, null, null)));
        assertEquals(List.of("F2-01"), codes(parking.allSlots(2, null, null, null, null)));
        assertEquals(List.of("F1-03"), codes(parking.allSlots(null, "reserved", null, null, null)));
        assertEquals(List.of("F1-04"), codes(parking.allSlots(null, null, "04", null, null)));
        assertEquals(List.of("F1-03", "F1-04"), codes(parking.allSlots(null, null, null, 1, 2)));
        SlotResponse held = parking.allSlots(1, "available", "f1-01", null, null).get(0);
        assertEquals("Employee 1", held.occupantName());
        assertThrows(FieldValidationException.class, () -> parking.allSlots(null, "palace", null, null, null));
    }

    private static List<String> codes(List<SlotResponse> list) {
        return list.stream().map(SlotResponse::code).toList();
    }

    @Test
    void employeesSeeFreeSlotsPagedAndNeverNames() {
        approve(ask("e1", "MH12AB1234"), a1);
        loginAs("e2", Role.EMPLOYEE);
        List<SlotResponse> free = parking.freeSlots(null, null, null);
        assertEquals(List.of("F1-02", "F2-01"), codes(free));
        assertTrue(free.stream().allMatch(s -> s.occupantName() == null));
        assertEquals(List.of("F2-01"), codes(parking.freeSlots(null, 1, 1)));
        assertEquals(List.of("F2-01"), codes(parking.freeSlots(2, null, null)));
    }

    @Test
    void allocationListsAreSearchedFilteredBySlotAndPaged() {
        approve(ask("e1", "MH12AB1234"), a1);
        approve(ask("e2", "MH14CD5678"), a2);
        approve(ask("e3", "MH14CD9999"), b1);
        loginAs("admin", Role.PARKING_ADMIN);
        assertEquals(3, parking.allocations(true, null, null, null, null).size());
        assertEquals(1, parking.allocations(true, null, a2.getId(), null, null).size());
        assertEquals(List.of("e3"), parking.allocations(true, "f2-01", null, null, null).stream().map(AllocationResponse::employeeUsername).toList());
        assertEquals(List.of("e1"), parking.allocations(true, "mh12ab", null, null, null).stream().map(AllocationResponse::employeeUsername).toList());
        assertEquals(List.of("e2"), parking.allocations(true, "employee 2", null, null, null).stream().map(AllocationResponse::employeeUsername).toList());
        assertEquals(1, parking.allocations(true, null, null, 1, 2).size());
        parking.release(allocationOf("e1"), "admin");
        assertEquals(2, parking.allocations(true, null, null, null, null).size());
        assertEquals(3, parking.allocations(false, null, null, null, null).size());
    }
}
