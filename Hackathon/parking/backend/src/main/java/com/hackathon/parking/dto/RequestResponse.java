package com.hackathon.parking.dto;

import java.time.LocalDateTime;

import com.hackathon.parking.entity.ParkingRequest;

/**
 * queuePosition is the 1-based place in line, set only while the request is PENDING. For a decided request, decidedBy is the admin
 * (approved, rejected) or the employee (cancelled). slotFloor, skippedAhead, floorDiffers and slotReserved describe an approval: the
 * floor of the slot given, how many earlier requests were passed over, whether the floor is not the one asked for, and whether the
 * bay is a reserved one.
 */
public record RequestResponse(Long id, String employeeUsername, String employeeName, String vehicleNumber,
                              Integer preferredFloor, String note, String status, Integer queuePosition,
                              LocalDateTime createdAt, String decidedBy, LocalDateTime decidedAt, String decisionReason,
                              String slotCode, Integer slotFloor, int skippedAhead, boolean floorDiffers, boolean slotReserved) {

    public static RequestResponse from(ParkingRequest r, Integer queuePosition) {
        Integer floor = r.getSlot() == null ? null : r.getSlot().getFloor();
        boolean differs = floor != null && r.getPreferredFloor() != null && !r.getPreferredFloor().equals(floor);
        boolean reserved = r.getSlot() != null && r.getSlot().getStatus() == com.hackathon.parking.entity.SlotStatus.RESERVED;
        return new RequestResponse(r.getId(), r.getEmployee().getUsername(), r.getEmployee().getFullname(),
                r.getVehicleNumber(), r.getPreferredFloor(), r.getNote(), r.getStatus().name(), queuePosition,
                r.getCreatedAt(), r.getDecidedBy(), r.getDecidedAt(), r.getDecisionReason(),
                r.getSlot() == null ? null : r.getSlot().getCode(), floor, r.getSkippedAhead(), differs, reserved);
    }
}
