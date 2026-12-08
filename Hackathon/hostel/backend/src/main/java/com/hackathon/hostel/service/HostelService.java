package com.hackathon.hostel.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.hostel.dto.AllocationResponse;
import com.hackathon.hostel.dto.HostelDashboard;
import com.hackathon.hostel.dto.RequestResponse;
import com.hackathon.hostel.dto.RoomAskBody;
import com.hackathon.hostel.dto.TypeOccupancy;
import com.hackathon.hostel.entity.RequestStatus;
import com.hackathon.hostel.entity.Room;
import com.hackathon.hostel.entity.RoomAllocation;
import com.hackathon.hostel.entity.RoomRequest;
import com.hackathon.hostel.entity.RoomType;
import com.hackathon.hostel.entity.User;
import com.hackathon.hostel.exception.BusinessRuleException;
import com.hackathon.hostel.exception.ConflictException;
import com.hackathon.hostel.exception.FieldValidationException;
import com.hackathon.hostel.exception.ForbiddenActionException;
import com.hackathon.hostel.exception.InvalidStatusException;
import com.hackathon.hostel.exception.ResourceNotFoundException;
import com.hackathon.hostel.repo.RoomAllocationRepository;
import com.hackathon.hostel.repo.RoomRepository;
import com.hackathon.hostel.repo.RoomRequestRepository;
import com.hackathon.hostel.repo.UserRepository;

/**
 * Room requests and allocations. Approving locks the room row, then the student row, then loads the request, so a bed
 * can only be given once and a student can only end up in one room, however many admins click at the same time. Moving a
 * resident locks both rooms (lowest id first, so two moves cannot wait on each other) and then the student.
 */
@Service
public class HostelService {

    private final RoomRequestRepository requests;
    private final RoomAllocationRepository allocations;
    private final RoomRepository rooms;
    private final UserRepository users;
    private final RoomService roomService;
    private final Clock clock;

    public HostelService(RoomRequestRepository requests, RoomAllocationRepository allocations, RoomRepository rooms,
                         UserRepository users, RoomService roomService, Clock clock) {
        this.requests = requests;
        this.allocations = allocations;
        this.rooms = rooms;
        this.users = users;
        this.roomService = roomService;
        this.clock = clock;
    }

    // ---------- student ----------

    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse ask(String username, RoomAskBody body) {
        User student = users.findByUsernameForUpdate(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
        RoomType preferred = body.preferredType() == null || body.preferredType().isBlank() ? null : RoomService.parseType(body.preferredType());
        if (allocations.existsByStudentAndVacatedAtIsNull(student)) {
            throw new ConflictException("You already have a room. Ask the warden if you want to move.");
        }
        if (requests.existsByStudentAndStatus(student, RequestStatus.PENDING)) {
            throw new ConflictException("You already have a pending request. Cancel it first to send a new one.");
        }
        String note = body.note() == null || body.note().isBlank() ? null : body.note().trim();
        RoomRequest saved = requests.save(new RoomRequest(student, preferred, note, now()));
        return RequestResponse.from(saved, (int) requests.countPendingAhead(saved.getCreatedAt(), saved.getId()) + 1);
    }

    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(readOnly = true)
    public List<RequestResponse> myRequests(String username) {
        return myRequests(username, null, null);
    }

    /** Newest first. page (from 0) and size (1 to 100) are optional. */
    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(readOnly = true)
    public List<RequestResponse> myRequests(String username, Integer page, Integer size) {
        User student = findStudent(username);
        return respond(inOrder(requests.mineIds(student, Paging.of(page, size))));
    }

    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse cancel(String username, Long id) {
        return cancel(username, id, null);
    }

    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse cancel(String username, Long id, String reason) {
        RoomRequestRepository.Peek peek = requests.peek(id)
                .orElseThrow(() -> new ResourceNotFoundException("Request not found with id " + id));
        if (!peek.getStudentUsername().equals(username)) {
            throw new ForbiddenActionException("You can only cancel your own request");
        }
        users.findByUsernameForUpdate(username); // serialise with an admin approving it right now
        RoomRequest request = requests.findById(id).orElseThrow();
        if (request.getStatus() != RequestStatus.PENDING) {
            throw new InvalidStatusException("Only a pending request can be cancelled; this one is "
                    + request.getStatus().name().toLowerCase(Locale.ROOT));
        }
        request.cancel(username, clean(reason), now());
        return RequestResponse.from(request, null);
    }

    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(readOnly = true)
    public AllocationResponse myAllocation(String username) {
        return allocations.findByStudentAndVacatedAtIsNull(findStudent(username)).map(AllocationResponse::from).orElse(null);
    }

    // ---------- admin ----------

    /** Pending requests come first, oldest first: that is the waiting list. Everything else follows, newest first. */
    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(readOnly = true)
    public List<RequestResponse> allRequests(RequestStatus status) {
        return allRequests(status, null, null, null);
    }

    /** search matches the student's name or username, or the room given. page (from 0) and size (1 to 100) are optional. */
    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(readOnly = true)
    public List<RequestResponse> allRequests(RequestStatus status, String search, Integer page, Integer size) {
        return respond(inOrder(requests.queueIds(status, Paging.like(search), Paging.of(page, size))));
    }

    /**
     * Allocates a room. A warden may approve a request ahead of the line or into a room of another type than the student asked for;
     * the response says how many earlier requests were passed (skippedAhead) and whether the type differs (typeDiffers).
     */
    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse approve(Long id, Long roomId, String admin) {
        RoomRequestRepository.Peek peek = requests.peek(id)
                .orElseThrow(() -> new ResourceNotFoundException("Request not found with id " + id));
        Room room = rooms.findByIdForUpdate(roomId).orElseThrow(() -> new FieldValidationException("roomId", "That room does not exist"));
        User student = users.findByUsernameForUpdate(peek.getStudentUsername()).orElseThrow();
        RoomRequest request = requests.findById(id).orElseThrow(); // loaded only after both locks are held
        if (request.getStatus() != RequestStatus.PENDING) {
            throw new InvalidStatusException("This request is already " + request.getStatus().name().toLowerCase(Locale.ROOT));
        }
        if (!room.isActive()) {
            throw new BusinessRuleException("Room " + room.getNumber() + " is closed for maintenance");
        }
        if (allocations.existsByStudentAndVacatedAtIsNull(student)) {
            throw new ConflictException(student.getFullname() + " already has a room");
        }
        if (roomService.occupiedBeds(room) >= room.getCapacity()) {
            throw new ConflictException("Room " + room.getNumber() + " is full");
        }
        LocalDateTime now = now();
        int skipped = (int) requests.countPendingAhead(request.getCreatedAt(), request.getId());
        allocations.save(new RoomAllocation(room, student, admin, now));
        request.approve(admin, room, skipped, now);
        return RequestResponse.from(request, null);
    }

    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse reject(Long id, String reason, String admin) {
        RoomRequestRepository.Peek peek = requests.peek(id)
                .orElseThrow(() -> new ResourceNotFoundException("Request not found with id " + id));
        users.findByUsernameForUpdate(peek.getStudentUsername());
        RoomRequest request = requests.findById(id).orElseThrow();
        if (request.getStatus() != RequestStatus.PENDING) {
            throw new InvalidStatusException("This request is already " + request.getStatus().name().toLowerCase(Locale.ROOT));
        }
        request.reject(admin, reason.trim(), now());
        return RequestResponse.from(request, null);
    }

    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(readOnly = true)
    public List<AllocationResponse> allocations(boolean activeOnly) {
        return allocations(activeOnly, null, null, null, null);
    }

    /** Newest first. search matches the student's name or username or the room number; roomId limits it to one room. */
    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(readOnly = true)
    public List<AllocationResponse> allocations(boolean activeOnly, String search, Long roomId, Integer page, Integer size) {
        List<Long> ids = allocations.allocationIds(activeOnly, roomId, Paging.like(search), Paging.of(page, size));
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, RoomAllocation> byId = allocations.findByIdIn(ids).stream().collect(Collectors.toMap(RoomAllocation::getId, a -> a));
        return ids.stream().map(byId::get).map(AllocationResponse::from).collect(Collectors.toList());
    }

    /** The student leaves; the bed becomes free for the next request. */
    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AllocationResponse vacate(Long id) {
        return vacate(id, null, null);
    }

    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AllocationResponse vacate(Long id, String admin, String reason) {
        Long roomId = allocations.roomIdOf(id)
                .orElseThrow(() -> new ResourceNotFoundException("Allocation not found with id " + id));
        rooms.findByIdForUpdate(roomId);
        RoomAllocation fresh = allocations.findById(id).orElseThrow();
        if (!fresh.isActive()) {
            throw new InvalidStatusException("This student has already left the room");
        }
        fresh.vacate(admin, clean(reason), now());
        return AllocationResponse.from(fresh);
    }

    /**
     * Moves a resident into another room in one step: the old stay is ended (with who and why) and a new one begins in the same moment,
     * so the student is never without a bed, and a move that cannot happen changes nothing.
     */
    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AllocationResponse move(Long id, Long targetRoomId, String admin, String reason) {
        Long fromId = allocations.roomIdOf(id)
                .orElseThrow(() -> new ResourceNotFoundException("Allocation not found with id " + id));
        if (!rooms.existsById(targetRoomId)) {
            throw new FieldValidationException("roomId", "That room does not exist");
        }
        Room from;
        Room to;
        if (fromId.equals(targetRoomId)) {
            from = to = rooms.findByIdForUpdate(fromId).orElseThrow();
        } else if (fromId < targetRoomId) {
            from = rooms.findByIdForUpdate(fromId).orElseThrow();
            to = rooms.findByIdForUpdate(targetRoomId).orElseThrow();
        } else {
            to = rooms.findByIdForUpdate(targetRoomId).orElseThrow();
            from = rooms.findByIdForUpdate(fromId).orElseThrow();
        }
        RoomAllocation current = allocations.findById(id).orElseThrow(); // loaded only after the rooms are locked
        if (!current.isActive()) {
            throw new InvalidStatusException("This student has already left the room");
        }
        if (from.getId().equals(to.getId())) {
            throw new FieldValidationException("roomId", current.getStudent().getFullname() + " already lives in room " + to.getNumber());
        }
        users.findByUsernameForUpdate(current.getStudent().getUsername());
        if (!to.isActive()) {
            throw new BusinessRuleException("Room " + to.getNumber() + " is closed for maintenance");
        }
        if (roomService.occupiedBeds(to) >= to.getCapacity()) {
            throw new ConflictException("Room " + to.getNumber() + " is full");
        }
        LocalDateTime now = now();
        String why = clean(reason);
        current.vacate(admin, why == null ? "Moved to room " + to.getNumber() : why, now);
        RoomAllocation next = new RoomAllocation(to, current.getStudent(), admin, now);
        next.movedFrom(from.getNumber());
        return AllocationResponse.from(allocations.save(next));
    }

    /** Beds, residents and room counts cover open rooms only; residents of a closed room are counted on their own. */
    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(readOnly = true)
    public HostelDashboard dashboard() {
        List<Room> all = rooms.findAllByOrderByFloorAscNumberAsc();
        Map<Long, Long> residents = roomService.residentCounts();
        List<Room> open = all.stream().filter(Room::isActive).collect(Collectors.toList());
        int beds = open.stream().mapToInt(Room::getCapacity).sum();
        int occupied = open.stream().mapToInt(r -> residents.getOrDefault(r.getId(), 0L).intValue()).sum();
        int inClosed = all.stream().filter(r -> !r.isActive()).mapToInt(r -> residents.getOrDefault(r.getId(), 0L).intValue()).sum();
        int fullRooms = (int) open.stream().filter(r -> residents.getOrDefault(r.getId(), 0L) >= r.getCapacity()).count();
        Map<RoomType, List<Room>> byType = open.stream().collect(Collectors.groupingBy(Room::getType));
        List<TypeOccupancy> types = Arrays.stream(RoomType.values()).filter(byType::containsKey).map(t -> {
            List<Room> list = byType.get(t);
            return new TypeOccupancy(t.name(), list.size(), list.stream().mapToInt(Room::getCapacity).sum(),
                    list.stream().mapToInt(r -> residents.getOrDefault(r.getId(), 0L).intValue()).sum());
        }).collect(Collectors.toList());
        return new HostelDashboard(all.size(), beds, occupied, Math.max(0, beds - occupied),
                beds == 0 ? 0 : (int) Math.round(100.0 * occupied / beds), requests.countByStatus(RequestStatus.PENDING), fullRooms,
                types, all.size() - open.size(), inClosed, requests.oldestPending());
    }

    // ---------- helpers ----------

    private LocalDateTime now() {
        // the database keeps microseconds, so a time read back must equal the one we hold
        return LocalDateTime.now(clock).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    }

    private static String clean(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    private User findStudent(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private List<RoomRequest> inOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, RoomRequest> byId = requests.findByIdIn(ids).stream().collect(Collectors.toMap(RoomRequest::getId, r -> r));
        return ids.stream().map(byId::get).collect(Collectors.toList());
    }

    /** Waiting-list places come from one query for the ids of the pending requests, and only when this page has a pending one. */
    private List<RequestResponse> respond(List<RoomRequest> rows) {
        Map<Long, Integer> places = new HashMap<>();
        if (rows.stream().anyMatch(r -> r.getStatus() == RequestStatus.PENDING)) {
            List<Long> pending = requests.pendingIds();
            for (int i = 0; i < pending.size(); i++) {
                places.put(pending.get(i), i + 1);
            }
        }
        return rows.stream().map(r -> RequestResponse.from(r, places.get(r.getId()))).collect(Collectors.toList());
    }
}
