package com.hackathon.parking.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.parking.dto.AllocationResponse;
import com.hackathon.parking.dto.AskBody;
import com.hackathon.parking.dto.FloorStats;
import com.hackathon.parking.dto.ParkingDashboard;
import com.hackathon.parking.dto.RequestResponse;
import com.hackathon.parking.dto.SlotBody;
import com.hackathon.parking.dto.SlotResponse;
import com.hackathon.parking.entity.ParkingAllocation;
import com.hackathon.parking.entity.ParkingRequest;
import com.hackathon.parking.entity.ParkingSlot;
import com.hackathon.parking.entity.RequestStatus;
import com.hackathon.parking.entity.SlotStatus;
import com.hackathon.parking.entity.User;
import com.hackathon.parking.exception.BusinessRuleException;
import com.hackathon.parking.exception.ConflictException;
import com.hackathon.parking.exception.FieldValidationException;
import com.hackathon.parking.exception.ForbiddenActionException;
import com.hackathon.parking.exception.InvalidStatusException;
import com.hackathon.parking.exception.ResourceNotFoundException;
import com.hackathon.parking.repo.ParkingAllocationRepository;
import com.hackathon.parking.repo.ParkingRequestRepository;
import com.hackathon.parking.repo.SlotRepository;
import com.hackathon.parking.repo.UserRepository;

/**
 * Slots, requests and allocations. Approving locks the slot row, then the employee row, and only then loads the request,
 * so a slot goes to one person, an employee holds one slot, and a decided request cannot be decided twice, however many
 * admins click at the same moment.
 */
@Service
public class ParkingService {

    private final SlotRepository slots;
    private final ParkingRequestRepository requests;
    private final ParkingAllocationRepository allocations;
    private final UserRepository users;
    private final Clock clock;

    public ParkingService(SlotRepository slots, ParkingRequestRepository requests, ParkingAllocationRepository allocations,
                          UserRepository users, Clock clock) {
        this.slots = slots;
        this.requests = requests;
        this.allocations = allocations;
        this.users = users;
        this.clock = clock;
    }

    // ---------- slots ----------

    /** Slots marked AVAILABLE that nobody holds, optionally on one floor. For employees (no names). */
    @Transactional(readOnly = true)
    public List<SlotResponse> freeSlots(Integer floor) {
        return freeSlots(floor, null, null);
    }

    /** page (from 0) and size (1 to 100) are optional; without them every free slot is returned. */
    @Transactional(readOnly = true)
    public List<SlotResponse> freeSlots(Integer floor, Integer page, Integer size) {
        return slotsInOrder(slots.freeSlotIds(floor, Paging.of(page, size))).stream()
                .map(s -> SlotResponse.from(s, false, null, null)).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<Integer> floors() {
        return slots.floors();
    }

    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(readOnly = true)
    public List<SlotResponse> allSlots(Integer floor) {
        return allSlots(floor, null, null, null, null);
    }

    /** Every slot with who holds it. status filters by the slot's own status; search matches the slot code. */
    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(readOnly = true)
    public List<SlotResponse> allSlots(Integer floor, String status, String search, Integer page, Integer size) {
        SlotStatus wanted = status == null || status.isBlank() ? null : parseStatus(status);
        List<ParkingSlot> found = slotsInOrder(slots.slotIds(floor, wanted, Paging.like(search), Paging.of(page, size)));
        Map<Long, ParkingAllocation> taken = heldIn(found.stream().map(ParkingSlot::getId).toList());
        return found.stream().map(s -> {
            ParkingAllocation a = taken.get(s.getId());
            return SlotResponse.from(s, a != null, a == null ? null : a.getEmployee().getFullname(), a == null ? null : a.getVehicleNumber());
        }).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional
    public SlotResponse createSlot(SlotBody body) {
        String code = normaliseCode(body.code());
        if (slots.existsByCode(code)) {
            throw duplicate(code);
        }
        SlotStatus status = body.status() == null || body.status().isBlank() ? SlotStatus.AVAILABLE : parseStatus(body.status());
        try {
            return SlotResponse.from(slots.saveAndFlush(new ParkingSlot(code, body.floor(), status)), false, null, null);
        } catch (DataIntegrityViolationException ex) { // created at the same moment
            throw duplicate(code);
        }
    }

    /**
     * While an employee is parked in a slot, its code, floor and status are locked (release or move them first), because the car has not
     * moved. Everything else about the slot can still be edited. Leaving "status" out keeps the status.
     */
    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SlotResponse updateSlot(Long id, SlotBody body) {
        ParkingSlot slot = slots.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Slot not found with id " + id));
        String code = normaliseCode(body.code());
        if (!slot.getCode().equals(code) && slots.existsByCode(code)) {
            throw duplicate(code);
        }
        SlotStatus status = body.status() == null || body.status().isBlank() ? slot.getStatus() : parseStatus(body.status());
        ParkingAllocation holder = heldIn(List.of(id)).get(id);
        if (holder != null) {
            String who = holder.getEmployee().getFullname() + " is parked in slot " + slot.getCode();
            if (status != slot.getStatus()) {
                throw new BusinessRuleException("Slot " + slot.getCode() + " is in use by " + holder.getEmployee().getFullname() + ". Release it first.");
            }
            if (!slot.getCode().equals(code)) {
                throw new FieldValidationException("code", who + ", so its code cannot change. Release or move them first.");
            }
            if (slot.getFloor() != body.floor()) {
                throw new FieldValidationException("floor", who + ", so its floor cannot change. Release or move them first.");
            }
        }
        slot.update(code, body.floor(), status);
        return SlotResponse.from(slot, holder != null, holder == null ? null : holder.getEmployee().getFullname(),
                holder == null ? null : holder.getVehicleNumber());
    }

    // ---------- employee ----------

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse ask(String username, AskBody body) {
        User employee = users.findByUsernameForUpdate(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
        String vehicle = normaliseVehicle(body.vehicleNumber());
        if (body.preferredFloor() != null && !slots.existsByFloor(body.preferredFloor())) {
            throw new FieldValidationException("preferredFloor", "There are no slots on floor " + body.preferredFloor() + ". Choose one of: "
                    + slots.floors().stream().map(String::valueOf).collect(Collectors.joining(", ")));
        }
        if (allocations.existsByEmployeeAndReleasedAtIsNull(employee)) {
            throw new ConflictException("You already have a parking slot. Ask the admin to release it before requesting another.");
        }
        if (requests.existsByEmployeeAndStatus(employee, RequestStatus.PENDING)) {
            throw new ConflictException("You already have a pending request. Cancel it first to send a new one.");
        }
        if (allocations.existsByVehicleNumberAndReleasedAtIsNull(vehicle)) {
            throw new ConflictException("Vehicle " + vehicle + " is already parked in an allocated slot");
        }
        if (requests.existsByVehicleNumberAndStatus(vehicle, RequestStatus.PENDING)) {
            throw new ConflictException("Vehicle " + vehicle + " is already on another employee's pending request. Check the number, or ask them to cancel it.");
        }
        String note = body.note() == null || body.note().isBlank() ? null : body.note().trim();
        ParkingRequest saved = requests.save(new ParkingRequest(employee, vehicle, body.preferredFloor(), note, now()));
        return RequestResponse.from(saved, (int) requests.countPendingAhead(saved.getCreatedAt(), saved.getId()) + 1);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<RequestResponse> myRequests(String username) {
        return myRequests(username, null, null);
    }

    /** Newest first. page (from 0) and size (1 to 100) are optional. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<RequestResponse> myRequests(String username, Integer page, Integer size) {
        return respond(requestsInOrder(requests.mineIds(findUser(username), Paging.of(page, size))));
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse cancel(String username, Long id) {
        return cancel(username, id, null);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse cancel(String username, Long id, String reason) {
        ParkingRequestRepository.Peek peek = requests.peek(id).orElseThrow(() -> new ResourceNotFoundException("Request not found with id " + id));
        if (!peek.getEmployeeUsername().equals(username)) {
            throw new ForbiddenActionException("You can only cancel your own request");
        }
        users.findByUsernameForUpdate(username); // serialise with an admin approving it right now
        ParkingRequest request = requests.findById(id).orElseThrow();
        if (request.getStatus() != RequestStatus.PENDING) {
            throw new InvalidStatusException("Only a pending request can be cancelled; this one is " + request.getStatus().name().toLowerCase(Locale.ROOT));
        }
        request.cancel(username, clean(reason), now());
        return RequestResponse.from(request, null);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public AllocationResponse myAllocation(String username) {
        return allocations.findByEmployeeAndReleasedAtIsNull(findUser(username)).map(AllocationResponse::from).orElse(null);
    }

    /** Every slot the employee has held, newest first. page (from 0) and size (1 to 100) are optional. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<AllocationResponse> myAllocations(String username, Integer page, Integer size) {
        return allocationsInOrder(allocations.mineIds(findUser(username), Paging.of(page, size)));
    }

    // ---------- admin ----------

    /** Pending requests come first, oldest first: that is the queue. Everything else follows, newest first. */
    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(readOnly = true)
    public List<RequestResponse> allRequests(RequestStatus status) {
        return allRequests(status, null, null, null);
    }

    /** search matches the employee's name or username, the vehicle number or the slot given. page (from 0) and size (1 to 100) are optional. */
    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(readOnly = true)
    public List<RequestResponse> allRequests(RequestStatus status, String search, Integer page, Integer size) {
        return respond(requestsInOrder(requests.queueIds(status, Paging.like(search), Paging.of(page, size))));
    }

    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse approve(Long id, Long slotId, String admin) {
        return approve(id, slotId, false, admin);
    }

    /**
     * Allocates a slot. A reserved bay is refused unless allowReserved is true. The admin may approve ahead of the queue or give a slot
     * on another floor than asked for; the response says so (skippedAhead, floorDiffers) and the screen asks for confirmation.
     */
    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse approve(Long id, Long slotId, boolean allowReserved, String admin) {
        ParkingRequestRepository.Peek peek = requests.peek(id).orElseThrow(() -> new ResourceNotFoundException("Request not found with id " + id));
        ParkingSlot slot = slots.findByIdForUpdate(slotId).orElseThrow(() -> new FieldValidationException("slotId", "That slot does not exist"));
        User employee = users.findByUsernameForUpdate(peek.getEmployeeUsername()).orElseThrow();
        ParkingRequest request = requests.findById(id).orElseThrow(); // loaded only after both locks are held
        if (request.getStatus() != RequestStatus.PENDING) {
            throw new InvalidStatusException("This request is already " + request.getStatus().name().toLowerCase(Locale.ROOT));
        }
        requireGivable(slot, allowReserved);
        if (allocations.existsByEmployeeAndReleasedAtIsNull(employee)) {
            throw new ConflictException(employee.getFullname() + " already has a slot");
        }
        if (allocations.existsBySlotAndReleasedAtIsNull(slot)) {
            throw new ConflictException("Slot " + slot.getCode() + " is already taken");
        }
        if (allocations.existsByVehicleNumberAndReleasedAtIsNull(request.getVehicleNumber())) {
            throw new ConflictException("Vehicle " + request.getVehicleNumber() + " is already parked in another slot");
        }
        LocalDateTime now = now();
        int skipped = (int) requests.countPendingAhead(request.getCreatedAt(), request.getId());
        allocations.save(new ParkingAllocation(slot, employee, request.getVehicleNumber(), admin, now));
        request.approve(admin, slot, skipped, now);
        return RequestResponse.from(request, null);
    }

    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RequestResponse reject(Long id, String reason, String admin) {
        ParkingRequestRepository.Peek peek = requests.peek(id).orElseThrow(() -> new ResourceNotFoundException("Request not found with id " + id));
        users.findByUsernameForUpdate(peek.getEmployeeUsername());
        ParkingRequest request = requests.findById(id).orElseThrow();
        if (request.getStatus() != RequestStatus.PENDING) {
            throw new InvalidStatusException("This request is already " + request.getStatus().name().toLowerCase(Locale.ROOT));
        }
        request.reject(admin, reason.trim(), now());
        return RequestResponse.from(request, null);
    }

    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(readOnly = true)
    public List<AllocationResponse> allocations(boolean activeOnly) {
        return allocations(activeOnly, null, null, null, null);
    }

    /** Newest first. search matches the employee's name or username, the vehicle or the slot code; slotId limits it to one slot. */
    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(readOnly = true)
    public List<AllocationResponse> allocations(boolean activeOnly, String search, Long slotId, Integer page, Integer size) {
        return allocationsInOrder(allocations.allocationIds(activeOnly, slotId, Paging.like(search), Paging.of(page, size)));
    }

    /** Ends the allocation; the slot is free for the next request. */
    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AllocationResponse release(Long id, String admin) {
        return release(id, admin, null);
    }

    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AllocationResponse release(Long id, String admin, String reason) {
        Long slotId = allocations.slotIdOf(id).orElseThrow(() -> new ResourceNotFoundException("Allocation not found with id " + id));
        slots.findByIdForUpdate(slotId);
        ParkingAllocation allocation = allocations.findById(id).orElseThrow();
        if (!allocation.isActive()) {
            throw new InvalidStatusException("This slot has already been released");
        }
        allocation.release(admin, clean(reason), now());
        return AllocationResponse.from(allocation);
    }

    /**
     * Moves an employee to another slot in one step: the old allocation is ended (with who and why) and a new one begins in the same
     * moment, so they are never without a slot, and a move that cannot happen changes nothing. Both slots are locked, lowest id first.
     */
    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AllocationResponse move(Long id, Long targetSlotId, boolean allowReserved, String admin, String reason) {
        Long fromId = allocations.slotIdOf(id).orElseThrow(() -> new ResourceNotFoundException("Allocation not found with id " + id));
        if (!slots.existsById(targetSlotId)) {
            throw new FieldValidationException("slotId", "That slot does not exist");
        }
        ParkingSlot from;
        ParkingSlot to;
        if (fromId.equals(targetSlotId)) {
            from = to = slots.findByIdForUpdate(fromId).orElseThrow();
        } else if (fromId < targetSlotId) {
            from = slots.findByIdForUpdate(fromId).orElseThrow();
            to = slots.findByIdForUpdate(targetSlotId).orElseThrow();
        } else {
            to = slots.findByIdForUpdate(targetSlotId).orElseThrow();
            from = slots.findByIdForUpdate(fromId).orElseThrow();
        }
        ParkingAllocation current = allocations.findById(id).orElseThrow(); // loaded only after the slots are locked
        if (!current.isActive()) {
            throw new InvalidStatusException("This slot has already been released");
        }
        if (from.getId().equals(to.getId())) {
            throw new FieldValidationException("slotId", current.getEmployee().getFullname() + " is already parked in slot " + to.getCode());
        }
        users.findByUsernameForUpdate(current.getEmployee().getUsername());
        requireGivable(to, allowReserved);
        if (allocations.existsBySlotAndReleasedAtIsNull(to)) {
            throw new ConflictException("Slot " + to.getCode() + " is already taken");
        }
        LocalDateTime now = now();
        String why = clean(reason);
        current.release(admin, why == null ? "Moved to slot " + to.getCode() : why, now);
        ParkingAllocation next = new ParkingAllocation(to, current.getEmployee(), current.getVehicleNumber(), admin, now);
        next.movedFrom(from.getCode());
        return AllocationResponse.from(allocations.save(next));
    }

    /** Usable bays are available ones plus reserved ones that are held; occupancy cannot pass 100%. */
    @PreAuthorize("hasRole('PARKING_ADMIN')")
    @Transactional(readOnly = true)
    public ParkingDashboard dashboard() {
        List<ParkingSlot> all = slots.findAllByOrderByFloorAscCodeAsc();
        Map<Long, ParkingAllocation> taken = activeBySlot();
        Map<Integer, List<ParkingSlot>> byFloor = all.stream().collect(Collectors.groupingBy(ParkingSlot::getFloor));
        List<FloorStats> floors = byFloor.keySet().stream().sorted().map(f -> stats(f, byFloor.get(f), taken)).collect(Collectors.toList());
        FloorStats total = stats(0, all, taken);
        int usable = total.occupied() + total.free();
        int reservedInUse = (int) all.stream().filter(s -> s.getStatus() == SlotStatus.RESERVED && taken.containsKey(s.getId())).count();
        return new ParkingDashboard(all.size(), total.occupied(), total.free(), total.reserved(), total.maintenance(),
                usable == 0 ? 0 : (int) Math.round(100.0 * total.occupied() / usable), requests.countByStatus(RequestStatus.PENDING), floors,
                reservedInUse, requests.oldestPending());
    }

    private static FloorStats stats(int floor, List<ParkingSlot> list, Map<Long, ParkingAllocation> taken) {
        int occupied = (int) list.stream().filter(s -> s.getStatus() != SlotStatus.MAINTENANCE && taken.containsKey(s.getId())).count();
        int free = (int) list.stream().filter(s -> s.getStatus() == SlotStatus.AVAILABLE && !taken.containsKey(s.getId())).count();
        int reserved = (int) list.stream().filter(s -> s.getStatus() == SlotStatus.RESERVED && !taken.containsKey(s.getId())).count();
        int maintenance = (int) list.stream().filter(s -> s.getStatus() == SlotStatus.MAINTENANCE).count();
        return new FloorStats(floor, list.size(), occupied, free, reserved, maintenance);
    }

    // ---------- helpers ----------

    private User findUser(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private Map<Long, ParkingAllocation> activeBySlot() {
        return allocations.findByReleasedAtIsNull().stream().collect(Collectors.toMap(a -> a.getSlot().getId(), Function.identity()));
    }

    /** Who holds each of these slots, by slot id. */
    private Map<Long, ParkingAllocation> heldIn(Collection<Long> slotIds) {
        if (slotIds.isEmpty()) {
            return Map.of();
        }
        return allocations.findActiveInSlots(slotIds).stream().collect(Collectors.toMap(a -> a.getSlot().getId(), Function.identity()));
    }

    /** A reserved bay needs the admin's explicit confirmation; a bay under maintenance can never be given. */
    private void requireGivable(ParkingSlot slot, boolean allowReserved) {
        if (slot.getStatus() == SlotStatus.MAINTENANCE || (slot.getStatus() == SlotStatus.RESERVED && !allowReserved)) {
            throw new BusinessRuleException("Slot " + slot.getCode() + " is " + slot.getStatus().name().toLowerCase(Locale.ROOT) + " and cannot be allocated"
                    + (slot.getStatus() == SlotStatus.RESERVED ? " without confirming that it is a reserved bay" : ""));
        }
    }

    private LocalDateTime now() {
        // the database keeps microseconds, so a time read back must equal the one we hold
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    private static String clean(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    private List<ParkingSlot> slotsInOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, ParkingSlot> byId = slots.findByIdIn(ids).stream().collect(Collectors.toMap(ParkingSlot::getId, s -> s));
        return ids.stream().map(byId::get).collect(Collectors.toList());
    }

    private List<ParkingRequest> requestsInOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, ParkingRequest> byId = requests.findByIdIn(ids).stream().collect(Collectors.toMap(ParkingRequest::getId, r -> r));
        return ids.stream().map(byId::get).collect(Collectors.toList());
    }

    private List<AllocationResponse> allocationsInOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, ParkingAllocation> byId = allocations.findByIdIn(ids).stream().collect(Collectors.toMap(ParkingAllocation::getId, a -> a));
        return ids.stream().map(byId::get).map(AllocationResponse::from).collect(Collectors.toList());
    }

    /** Queue places come from one query for the ids of the pending requests, and only when this page has a pending one. */
    private List<RequestResponse> respond(List<ParkingRequest> rows) {
        Map<Long, Integer> places = new HashMap<>();
        if (rows.stream().anyMatch(r -> r.getStatus() == RequestStatus.PENDING)) {
            List<Long> pending = requests.pendingIds();
            for (int i = 0; i < pending.size(); i++) {
                places.put(pending.get(i), i + 1);
            }
        }
        return rows.stream().map(r -> RequestResponse.from(r, places.get(r.getId()))).collect(Collectors.toList());
    }

    private String normaliseCode(String code) {
        return code.trim().replaceAll("\\s+", " ").toUpperCase(Locale.ROOT);
    }

    /** "mh 12-ab 1234" -> "MH12AB1234". Must have 6 to 12 letters or digits, at least one of each. */
    static String normaliseVehicle(String raw) {
        String vehicle = raw.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        if (!vehicle.matches("[A-Z0-9]{6,12}") || !vehicle.matches(".*[A-Z].*") || !vehicle.matches(".*[0-9].*")) {
            throw new FieldValidationException("vehicleNumber", "Enter a valid vehicle number such as MH12AB1234");
        }
        return vehicle;
    }

    private SlotStatus parseStatus(String value) {
        try {
            return SlotStatus.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new FieldValidationException("status", "Choose one of: " + Arrays.stream(SlotStatus.values()).map(s -> s.name().toLowerCase(Locale.ROOT)).collect(Collectors.joining(", ")));
        }
    }

    private FieldValidationException duplicate(String code) {
        return new FieldValidationException("code", "Slot " + code + " already exists");
    }
}
