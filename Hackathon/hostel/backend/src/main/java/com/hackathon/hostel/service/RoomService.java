package com.hackathon.hostel.service;

import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.hostel.dto.RoomRequestBody;
import com.hackathon.hostel.dto.RoomResponse;
import com.hackathon.hostel.entity.Room;
import com.hackathon.hostel.entity.RoomType;
import com.hackathon.hostel.exception.FieldValidationException;
import com.hackathon.hostel.exception.ResourceNotFoundException;
import com.hackathon.hostel.repo.RoomAllocationRepository;
import com.hackathon.hostel.repo.RoomRepository;

@Service
public class RoomService {

    private final RoomRepository rooms;
    private final RoomAllocationRepository allocations;

    public RoomService(RoomRepository rooms, RoomAllocationRepository allocations) {
        this.rooms = rooms;
        this.allocations = allocations;
    }

    /** Rooms that are active and still have a free bed, optionally of one type. For students. */
    @Transactional(readOnly = true)
    public List<RoomResponse> available(String type) {
        return available(type, null, null);
    }

    /** page (from 0) and size (1 to 100) are optional; without them every room is returned. */
    @Transactional(readOnly = true)
    public List<RoomResponse> available(String type, Integer page, Integer size) {
        RoomType wanted = type == null || type.isBlank() ? null : parseType(type);
        List<Room> found = inOrder(rooms.freeRoomIds(wanted, Paging.of(page, size)));
        Map<Long, Long> taken = residentCounts();
        // students only see how many beds are taken, never who lives there
        return found.stream().map(r -> RoomResponse.from(r, taken.getOrDefault(r.getId(), 0L).intValue(), List.of())).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(readOnly = true)
    public List<RoomResponse> listAll(String type) {
        return listAll(type, null, null, null, null, null);
    }

    /** Every room with who lives in it. open: only open (true) or closed (false) rooms; search matches the room number. */
    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(readOnly = true)
    public List<RoomResponse> listAll(String type, String search, Boolean open, Integer floor, Integer page, Integer size) {
        RoomType wanted = type == null || type.isBlank() ? null : parseType(type);
        List<Room> found = inOrder(rooms.roomIds(wanted, open, floor, Paging.like(search), Paging.of(page, size)));
        Map<Long, List<String>> occupants = occupantsIn(found.stream().map(Room::getId).toList());
        return found.stream().map(r -> RoomResponse.from(r, occupants.getOrDefault(r.getId(), List.of()))).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional
    public RoomResponse create(RoomRequestBody body) {
        String number = normalise(body.number());
        if (rooms.existsByNumber(number)) {
            throw duplicate(number);
        }
        try {
            Room saved = rooms.saveAndFlush(new Room(number, body.floor(), parseType(body.type()), body.capacity()));
            return RoomResponse.from(saved, List.of());
        } catch (DataIntegrityViolationException ex) { // created at the same moment
            throw duplicate(number);
        }
    }

    /**
     * A room that students live in cannot be closed or change type until they have left or been moved, and its capacity cannot go below
     * the number of residents. Leaving "active" out keeps the room as it is.
     */
    @PreAuthorize("hasRole('HOSTEL_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public RoomResponse update(Long id, RoomRequestBody body) {
        Room room = rooms.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Room not found with id " + id));
        String number = normalise(body.number());
        if (!room.getNumber().equals(number) && rooms.existsByNumber(number)) {
            throw duplicate(number);
        }
        List<String> occupants = occupantsIn(List.of(id)).getOrDefault(id, List.of());
        RoomType type = parseType(body.type());
        boolean active = body.active() == null ? room.isActive() : body.active();
        if (body.capacity() < occupants.size()) {
            throw new FieldValidationException("capacity", occupants.size() + " students live here, so the capacity cannot be below " + occupants.size());
        }
        if (!occupants.isEmpty() && type != room.getType()) {
            throw new FieldValidationException("type", names(occupants) + " live here, so the type cannot change. Move them or mark them as left first.");
        }
        if (!occupants.isEmpty() && room.isActive() && !active) {
            throw new FieldValidationException("active", names(occupants) + " live here, so the room cannot be closed. Move them or mark them as left first.");
        }
        room.update(number, body.floor(), type, body.capacity(), active);
        return RoomResponse.from(room, occupants);
    }

    /** Names of the students living in each of these rooms, by room id. */
    Map<Long, List<String>> occupantsIn(Collection<Long> roomIds) {
        if (roomIds.isEmpty()) {
            return Map.of();
        }
        return allocations.findActiveInRooms(roomIds).stream().collect(Collectors.groupingBy(
                a -> a.getRoom().getId(), Collectors.mapping(a -> a.getStudent().getFullname(), Collectors.toList())));
    }

    /** Residents per room id, for rooms with at least one. */
    Map<Long, Long> residentCounts() {
        return allocations.residentCounts().stream().collect(Collectors.toMap(r -> (Long) r[0], r -> (Long) r[1]));
    }

    private List<Room> inOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Room> byId = rooms.findByIdIn(ids).stream().collect(Collectors.toMap(Room::getId, r -> r));
        return ids.stream().map(byId::get).collect(Collectors.toList());
    }

    /** "Aarav and Diya", "Aarav, Diya and 2 others". */
    static String names(List<String> people) {
        if (people.size() == 1) {
            return people.get(0);
        }
        if (people.size() == 2) {
            return people.get(0) + " and " + people.get(1);
        }
        return people.get(0) + ", " + people.get(1) + " and " + (people.size() - 2) + (people.size() == 3 ? " other" : " others");
    }

    static RoomType parseType(String value) {
        try {
            return RoomType.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new FieldValidationException("type", "Choose one of: single, double, triple, dormitory");
        }
    }

    private String normalise(String number) {
        return number.trim().replaceAll("\\s+", " ").toUpperCase(Locale.ROOT);
    }

    private FieldValidationException duplicate(String number) {
        return new FieldValidationException("number", "Room " + number + " already exists");
    }

    /** Used by HostelService to check a room's free beds. */
    long occupiedBeds(Room room) {
        return allocations.countByRoomAndVacatedAtIsNull(room);
    }
}
