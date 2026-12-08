package com.hackathon.hostel.service;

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

import com.hackathon.hostel.dto.AllocationResponse;
import com.hackathon.hostel.dto.HostelDashboard;
import com.hackathon.hostel.dto.RequestResponse;
import com.hackathon.hostel.dto.RoomAskBody;
import com.hackathon.hostel.dto.RoomRequestBody;
import com.hackathon.hostel.dto.RoomResponse;
import com.hackathon.hostel.entity.RequestStatus;
import com.hackathon.hostel.entity.Role;
import com.hackathon.hostel.entity.Room;
import com.hackathon.hostel.entity.RoomAllocation;
import com.hackathon.hostel.entity.RoomType;
import com.hackathon.hostel.entity.User;
import com.hackathon.hostel.exception.BusinessRuleException;
import com.hackathon.hostel.exception.ConflictException;
import com.hackathon.hostel.exception.FieldValidationException;
import com.hackathon.hostel.exception.InvalidStatusException;
import com.hackathon.hostel.exception.ResourceNotFoundException;
import com.hackathon.hostel.repo.RoomAllocationRepository;
import com.hackathon.hostel.repo.RoomRepository;
import com.hackathon.hostel.repo.RoomRequestRepository;
import com.hackathon.hostel.repo.UserRepository;

/** The rules added in the Hostel hardening: closed rooms, type changes, the waiting list, moves, history and paging. */
@SpringBootTest
@ActiveProfiles("test")
class HostelRulesTest {

    @Autowired HostelService hostel;
    @Autowired RoomService roomService;
    @Autowired RoomRepository rooms;
    @Autowired RoomRequestRepository requests;
    @Autowired RoomAllocationRepository allocations;
    @Autowired UserRepository users;

    Room single;
    Room doubleRoom;
    Room second;
    Room closed;

    @BeforeEach
    void setUp() {
        allocations.deleteAll();
        requests.deleteAll();
        rooms.deleteAll();
        users.deleteAll();
        users.save(new User("warden", "x", "Warden", Role.HOSTEL_ADMIN));
        for (int i = 1; i <= 6; i++) {
            users.save(new User("s" + i, "x", "Student " + i, Role.STUDENT));
        }
        single = rooms.save(new Room("A-101", 1, RoomType.SINGLE, 1));
        doubleRoom = rooms.save(new Room("A-102", 1, RoomType.DOUBLE, 2));
        second = rooms.save(new Room("B-201", 2, RoomType.DOUBLE, 2));
        closed = new Room("A-103", 1, RoomType.SINGLE, 1);
        closed.update("A-103", 1, RoomType.SINGLE, 1, false);
        closed = rooms.save(closed);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    static void loginAs(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "x",
                AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    RequestResponse ask(String student, String type) {
        loginAs(student, Role.STUDENT);
        return hostel.ask(student, new RoomAskBody(type, null));
    }

    RequestResponse approve(RequestResponse request, Room room) {
        loginAs("warden", Role.HOSTEL_ADMIN);
        return hostel.approve(request.id(), room.getId(), "warden");
    }

    RoomRequestBody body(Room r, String type, int capacity, Boolean active) {
        return new RoomRequestBody(r.getNumber(), r.getFloor(), type, capacity, active);
    }

    Long allocationOf(String student) {
        return allocations.findByStudentAndVacatedAtIsNull(users.findByUsername(student).orElseThrow()).orElseThrow().getId();
    }

    // ---------- closed rooms and the dashboard ----------

    @Test
    void occupancyNeverPassesOneHundredEvenWhenResidentsLiveInAClosedRoom() {
        // a state from before closing was refused: two students in a room that is now closed
        allocations.save(new RoomAllocation(closed, users.findByUsername("s1").orElseThrow(), "warden"));
        allocations.save(new RoomAllocation(closed, users.findByUsername("s2").orElseThrow(), "warden"));
        approve(ask("s3", null), single);
        loginAs("warden", Role.HOSTEL_ADMIN);
        HostelDashboard d = hostel.dashboard();
        assertEquals(5, d.beds()); // single 1 + double 2 + double 2; the closed room is left out
        assertEquals(1, d.occupied());
        assertEquals(20, d.occupancyPercent());
        assertEquals(2, d.residentsInClosedRooms());
        assertEquals(1, d.closedRooms());
        assertTrue(d.byType().stream().allMatch(t -> t.occupied() <= t.beds()));
    }

    @Test
    void dashboardShowsWhenTheOldestRequestWasSent() {
        loginAs("warden", Role.HOSTEL_ADMIN);
        assertNull(hostel.dashboard().oldestPendingAt());
        RequestResponse first = ask("s1", null);
        ask("s2", null);
        loginAs("warden", Role.HOSTEL_ADMIN);
        assertEquals(first.createdAt(), hostel.dashboard().oldestPendingAt());
        assertEquals(2, hostel.dashboard().pendingRequests());
    }

    @Test
    void leavingActiveOutKeepsTheRoomAsItIs() {
        loginAs("warden", Role.HOSTEL_ADMIN);
        assertFalse(roomService.update(closed.getId(), body(closed, "SINGLE", 1, null)).active()); // still closed
        assertTrue(roomService.update(single.getId(), body(single, "SINGLE", 1, null)).active()); // still open
        assertTrue(roomService.update(closed.getId(), body(closed, "SINGLE", 1, true)).active()); // asked to open
    }

    @Test
    void aRoomWithResidentsCannotBeClosedOrChangeTypeUntilTheyLeave() {
        approve(ask("s1", null), doubleRoom);
        approve(ask("s2", null), doubleRoom);
        loginAs("warden", Role.HOSTEL_ADMIN);
        FieldValidationException close = assertThrows(FieldValidationException.class,
                () -> roomService.update(doubleRoom.getId(), body(doubleRoom, "DOUBLE", 2, false)));
        assertEquals("active", close.getField());
        assertTrue(close.getMessage().contains("Student 1") && close.getMessage().contains("Student 2"));
        FieldValidationException retype = assertThrows(FieldValidationException.class,
                () -> roomService.update(doubleRoom.getId(), body(doubleRoom, "DORMITORY", 2, true)));
        assertEquals("type", retype.getField());
        // other edits still work while people live there
        assertEquals(4, roomService.update(doubleRoom.getId(), body(doubleRoom, "DOUBLE", 4, true)).capacity());

        hostel.vacate(allocationOf("s1"));
        hostel.vacate(allocationOf("s2"));
        assertFalse(roomService.update(doubleRoom.getId(), body(doubleRoom, "DOUBLE", 4, false)).active());
        assertEquals("DORMITORY", roomService.update(doubleRoom.getId(), body(doubleRoom, "DORMITORY", 4, false)).type());
    }

    @Test
    void manyResidentsAreNamedBriefly() {
        assertEquals("A", RoomService.names(List.of("A")));
        assertEquals("A and B", RoomService.names(List.of("A", "B")));
        assertEquals("A, B and 1 other", RoomService.names(List.of("A", "B", "C")));
        assertEquals("A, B and 3 others", RoomService.names(List.of("A", "B", "C", "D", "E")));
    }

    // ---------- the waiting list and the type ----------

    @Test
    void approvingAheadOfTheLineIsAllowedAndCountsWhoWasPassed() {
        RequestResponse first = ask("s1", null);
        RequestResponse secondRequest = ask("s2", null);
        RequestResponse third = ask("s3", null);
        assertEquals(0, approve(first, doubleRoom).skippedAhead());
        assertEquals(1, approve(third, doubleRoom).skippedAhead()); // s2 is still waiting and was passed
        assertEquals(0, approve(secondRequest, second).skippedAhead()); // nobody earlier is left
    }

    @Test
    void approvingIntoAnotherTypeIsAllowedAndFlagged() {
        RequestResponse given = approve(ask("s1", "single"), doubleRoom);
        assertEquals("APPROVED", given.status());
        assertTrue(given.typeDiffers());
        assertEquals("DOUBLE", given.roomType());
        assertFalse(approve(ask("s2", "double"), doubleRoom).typeDiffers());
        assertFalse(approve(ask("s3", null), second).typeDiffers()); // no preference, so nothing to differ from
    }

    @Test
    void listsAreInWaitingListOrderAndPagedInSql() {
        for (int i = 1; i <= 5; i++) {
            ask("s" + i, null);
        }
        loginAs("warden", Role.HOSTEL_ADMIN);
        assertEquals(List.of(1, 2, 3, 4, 5), hostel.allRequests(null).stream().map(RequestResponse::queuePosition).toList());
        List<RequestResponse> page = hostel.allRequests(RequestStatus.PENDING, null, 1, 2);
        assertEquals(List.of("s3", "s4"), page.stream().map(RequestResponse::studentUsername).toList());
        assertEquals(List.of(3, 4), page.stream().map(RequestResponse::queuePosition).toList()); // places are the real ones
        assertThrows(FieldValidationException.class, () -> hostel.allRequests(null, null, 0, 0));
        assertThrows(FieldValidationException.class, () -> hostel.allRequests(null, null, 0, 101));
        assertThrows(FieldValidationException.class, () -> hostel.allRequests(null, null, -1, 5));
    }

    @Test
    void decidedRequestsComeAfterThePendingOnesNewestFirst() {
        RequestResponse a = ask("s1", null);
        RequestResponse b = ask("s2", null);
        ask("s3", null);
        approve(a, doubleRoom);
        loginAs("warden", Role.HOSTEL_ADMIN);
        hostel.reject(b.id(), "No space", "warden");
        assertEquals(List.of("s3", "s2", "s1"), hostel.allRequests(null).stream().map(RequestResponse::studentUsername).toList());
    }

    @Test
    void searchMatchesNameUsernameAndRoomAndTreatsWildcardsAsText() {
        approve(ask("s1", null), doubleRoom);
        ask("s2", null);
        loginAs("warden", Role.HOSTEL_ADMIN);
        assertEquals(List.of("s1"), hostel.allRequests(null, "a-102", null, null).stream().map(RequestResponse::studentUsername).toList());
        assertEquals(List.of("s2"), hostel.allRequests(null, "STUDENT 2", null, null).stream().map(RequestResponse::studentUsername).toList());
        assertTrue(hostel.allRequests(null, "%", null, null).isEmpty()); // "%" is not "match everything"
        assertTrue(hostel.allRequests(null, "_", null, null).isEmpty());
        assertEquals(2, hostel.allRequests(null, "  ", null, null).size()); // a blank search means no search
    }

    @Test
    void myRequestsAreNewestFirstAndCanBePaged() {
        loginAs("s1", Role.STUDENT);
        RequestResponse one = hostel.ask("s1", new RoomAskBody(null, null));
        hostel.cancel("s1", one.id());
        RequestResponse two = hostel.ask("s1", new RoomAskBody(null, null));
        assertEquals(List.of(two.id(), one.id()), hostel.myRequests("s1").stream().map(RequestResponse::id).toList());
        assertEquals(List.of(one.id()), hostel.myRequests("s1", 1, 1).stream().map(RequestResponse::id).toList());
    }

    // ---------- who did it, and why ----------

    @Test
    void cancellationKeepsWhoAndWhy() {
        RequestResponse r = ask("s1", null);
        loginAs("s1", Role.STUDENT);
        RequestResponse cancelled = hostel.cancel("s1", r.id(), "  Found a flat  ");
        assertEquals("CANCELLED", cancelled.status());
        assertEquals("s1", cancelled.decidedBy());
        assertEquals("Found a flat", cancelled.decisionReason());
        assertNull(hostel.cancel("s1", ask("s1", null).id()).decisionReason()); // the plain form still works
    }

    @Test
    void vacatingKeepsWhoAndWhy() {
        approve(ask("s1", null), single);
        loginAs("warden", Role.HOSTEL_ADMIN);
        AllocationResponse left = hostel.vacate(allocationOf("s1"), "warden", " Course finished ");
        assertEquals("warden", left.vacatedBy());
        assertEquals("Course finished", left.vacateReason());
        assertFalse(left.active());
    }

    // ---------- moving a resident ----------

    @Test
    void moveEndsTheOldStayAndStartsTheNewOneInOneStep() {
        approve(ask("s1", null), doubleRoom);
        Long before = allocationOf("s1");
        loginAs("warden", Role.HOSTEL_ADMIN);
        AllocationResponse moved = hostel.move(before, second.getId(), "warden", null);
        assertEquals("B-201", moved.roomNumber());
        assertEquals("A-102", moved.movedFrom());
        assertTrue(moved.active());
        AllocationResponse old = hostel.allocations(false).stream().filter(a -> a.id().equals(before)).findFirst().orElseThrow();
        assertFalse(old.active());
        assertEquals("warden", old.vacatedBy());
        assertEquals("Moved to room B-201", old.vacateReason());
        assertEquals(1, hostel.allocations(true).size()); // still exactly one bed in use
        loginAs("s1", Role.STUDENT);
        assertEquals("B-201", hostel.myAllocation("s1").roomNumber());
        assertEquals(0, roomService.occupiedBeds(doubleRoom));
        assertEquals(1, roomService.occupiedBeds(second));
    }

    @Test
    void moveKeepsTheWardensReasonWhenGiven() {
        approve(ask("s1", null), doubleRoom);
        Long before = allocationOf("s1");
        loginAs("warden", Role.HOSTEL_ADMIN);
        hostel.move(before, second.getId(), "warden", "Quieter floor");
        AllocationResponse old = hostel.allocations(false).stream().filter(a -> a.id().equals(before)).findFirst().orElseThrow();
        assertEquals("Quieter floor", old.vacateReason());
    }

    @Test
    void aMoveThatCannotHappenChangesNothing() {
        approve(ask("s1", null), single);
        approve(ask("s2", null), doubleRoom);
        approve(ask("s3", null), doubleRoom); // doubleRoom is now full
        Long id = allocationOf("s1");
        loginAs("warden", Role.HOSTEL_ADMIN);
        assertThrows(ConflictException.class, () -> hostel.move(id, doubleRoom.getId(), "warden", null)); // full
        assertThrows(BusinessRuleException.class, () -> hostel.move(id, closed.getId(), "warden", null)); // closed
        assertEquals("roomId", assertThrows(FieldValidationException.class, () -> hostel.move(id, single.getId(), "warden", null)).getField());
        assertEquals("roomId", assertThrows(FieldValidationException.class, () -> hostel.move(id, 999_999L, "warden", null)).getField());
        assertEquals(id, allocationOf("s1")); // still the same stay in the same room
        assertEquals(3, hostel.allocations(true).size());
    }

    @Test
    void aStudentWhoHasLeftCannotBeMoved() {
        approve(ask("s1", null), doubleRoom);
        Long id = allocationOf("s1");
        loginAs("warden", Role.HOSTEL_ADMIN);
        hostel.vacate(id);
        assertThrows(InvalidStatusException.class, () -> hostel.move(id, second.getId(), "warden", null));
        assertThrows(ResourceNotFoundException.class, () -> hostel.move(999_999L, second.getId(), "warden", null));
    }

    @Test
    void twoStudentsMovedIntoTheLastBedAtOnceLeaveOneInPlace() throws Exception {
        approve(ask("s1", null), single);
        approve(ask("s2", null), doubleRoom);
        approve(ask("s3", null), doubleRoom);
        approve(ask("s4", null), second); // second has one bed left
        Long a = allocationOf("s1");
        Long b = allocationOf("s2");
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Boolean> one = pool.submit(() -> tryMoveTo(a, second));
            Future<Boolean> two = pool.submit(() -> tryMoveTo(b, second));
            assertEquals(1, (one.get() ? 1 : 0) + (two.get() ? 1 : 0));
        } finally {
            pool.shutdownNow();
        }
        assertEquals(2, roomService.occupiedBeds(second));
        assertEquals(4, allocations.findByVacatedAtIsNull().size()); // nobody lost, nobody duplicated
    }

    @Test
    void twoMovesAcrossEachOtherDoNotDeadlock() throws Exception {
        approve(ask("s1", null), doubleRoom);
        approve(ask("s2", null), second);
        Long a = allocationOf("s1");
        Long b = allocationOf("s2");
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Boolean> one = pool.submit(() -> tryMoveTo(a, second));
            Future<Boolean> two = pool.submit(() -> tryMoveTo(b, doubleRoom));
            one.get(20, TimeUnit.SECONDS);
            two.get(20, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }
        assertEquals(2, allocations.findByVacatedAtIsNull().size());
    }

    private boolean tryMoveTo(Long allocationId, Room target) {
        loginAs("warden", Role.HOSTEL_ADMIN);
        try {
            hostel.move(allocationId, target.getId(), "warden", null);
            return true;
        } catch (ConflictException | InvalidStatusException ex) {
            return false;
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    // ---------- rooms and residents lists ----------

    @Test
    void roomListsFilterSearchAndPage() {
        approve(ask("s1", null), doubleRoom);
        loginAs("warden", Role.HOSTEL_ADMIN);
        assertEquals(List.of("A-101", "A-102", "A-103", "B-201"), numbers(roomService.listAll(null, null, null, null, null, null)));
        assertEquals(List.of("A-103"), numbers(roomService.listAll(null, null, false, null, null, null)));
        assertEquals(List.of("B-201"), numbers(roomService.listAll(null, null, null, 2, null, null)));
        assertEquals(List.of("A-102", "B-201"), numbers(roomService.listAll("double", null, null, null, null, null)));
        assertEquals(List.of("A-103"), numbers(roomService.listAll(null, "103", null, null, null, null)));
        assertEquals(List.of("A-102"), numbers(roomService.listAll(null, null, null, null, 1, 1)));
        assertEquals(List.of("Student 1"), roomService.listAll("double", "a-102", null, null, null, null).get(0).occupants());
    }

    private static List<String> numbers(List<RoomResponse> list) {
        return list.stream().map(RoomResponse::number).toList();
    }

    @Test
    void studentsSeeFreeRoomsPagedAndNeverNames() {
        approve(ask("s1", null), single); // A-101 is now full
        loginAs("s2", Role.STUDENT);
        List<RoomResponse> free = roomService.available(null, null, null);
        assertEquals(List.of("A-102", "B-201"), numbers(free));
        assertTrue(free.stream().allMatch(r -> r.occupants().isEmpty()));
        assertEquals(List.of("B-201"), numbers(roomService.available(null, 1, 1)));
        approve(ask("s2", null), doubleRoom);
        loginAs("s3", Role.STUDENT);
        assertEquals(1, roomService.available("double", null, null).stream().filter(r -> r.number().equals("A-102")).findFirst().orElseThrow().bedsLeft());
    }

    @Test
    void residentListsCanBeSearchedFilteredByRoomAndPaged() {
        approve(ask("s1", null), doubleRoom);
        approve(ask("s2", null), doubleRoom);
        approve(ask("s3", null), second);
        loginAs("warden", Role.HOSTEL_ADMIN);
        assertEquals(3, hostel.allocations(true, null, null, null, null).size());
        assertEquals(2, hostel.allocations(true, null, doubleRoom.getId(), null, null).size());
        assertEquals(List.of("s3"), hostel.allocations(true, "b-201", null, null, null).stream().map(AllocationResponse::studentUsername).toList());
        assertEquals(List.of("s2"), hostel.allocations(true, "student 2", null, null, null).stream().map(AllocationResponse::studentUsername).toList());
        assertEquals(1, hostel.allocations(true, null, null, 1, 2).size());
        hostel.vacate(allocationOf("s1"));
        assertEquals(2, hostel.allocations(true, null, null, null, null).size());
        assertEquals(3, hostel.allocations(false, null, null, null, null).size());
    }
}
