package com.hackathon.parking.dto;

import java.time.LocalDateTime;

import com.hackathon.parking.entity.ParkingAllocation;

/**
 * releaseReason says why a stay ended; movedFrom is the slot an employee came from when they were moved; slotStatus is the slot's own
 * status (a RESERVED bay can be held when the admin confirmed it).
 */
public record AllocationResponse(Long id, Long slotId, String slotCode, int floor, String employeeUsername,
                                 String employeeName, String vehicleNumber, LocalDateTime allocatedAt,
                                 String allocatedBy, LocalDateTime releasedAt, String releasedBy, boolean active,
                                 String releaseReason, String movedFrom, String slotStatus) {

    public static AllocationResponse from(ParkingAllocation a) {
        return new AllocationResponse(a.getId(), a.getSlot().getId(), a.getSlot().getCode(), a.getSlot().getFloor(),
                a.getEmployee().getUsername(), a.getEmployee().getFullname(), a.getVehicleNumber(), a.getAllocatedAt(),
                a.getAllocatedBy(), a.getReleasedAt(), a.getReleasedBy(), a.isActive(), a.getReleaseReason(), a.getMovedFrom(),
                a.getSlot().getStatus().name());
    }
}
