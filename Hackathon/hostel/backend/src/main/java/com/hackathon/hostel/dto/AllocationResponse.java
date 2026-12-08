package com.hackathon.hostel.dto;

import java.time.LocalDateTime;

import com.hackathon.hostel.entity.RoomAllocation;

/** vacatedBy and vacateReason say who ended a stay and why; movedFrom is the room a student came from when they were moved. */
public record AllocationResponse(Long id, Long roomId, String roomNumber, int floor, String roomType, String studentUsername,
                                 String studentName, LocalDateTime allocatedAt, String allocatedBy, LocalDateTime vacatedAt,
                                 boolean active, String vacatedBy, String vacateReason, String movedFrom) {

    public static AllocationResponse from(RoomAllocation a) {
        return new AllocationResponse(a.getId(), a.getRoom().getId(), a.getRoom().getNumber(), a.getRoom().getFloor(),
                a.getRoom().getType().name(), a.getStudent().getUsername(), a.getStudent().getFullname(),
                a.getAllocatedAt(), a.getAllocatedBy(), a.getVacatedAt(), a.isActive(), a.getVacatedBy(),
                a.getVacateReason(), a.getMovedFrom());
    }
}
