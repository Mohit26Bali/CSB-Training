package com.hackathon.hostel.dto;

import java.time.LocalDateTime;

import com.hackathon.hostel.entity.RoomRequest;

/**
 * queuePosition is the 1-based place on the waiting list, set only while the request is PENDING. For a decided request, decidedBy is
 * the warden (approved, rejected) or the student (cancelled). roomType, skippedAhead and typeDiffers describe an approval: the type of
 * the room given, how many earlier requests were passed over, and whether the room is not the type the student asked for.
 */
public record RequestResponse(Long id, String studentUsername, String studentName, String preferredType, String note,
                              String status, Integer queuePosition, LocalDateTime createdAt, String decidedBy,
                              LocalDateTime decidedAt, String decisionReason, String roomNumber, String roomType,
                              int skippedAhead, boolean typeDiffers) {

    public static RequestResponse from(RoomRequest r, Integer queuePosition) {
        String given = r.getRoom() == null ? null : r.getRoom().getType().name();
        boolean differs = given != null && r.getPreferredType() != null && r.getPreferredType() != r.getRoom().getType();
        return new RequestResponse(r.getId(), r.getStudent().getUsername(), r.getStudent().getFullname(),
                r.getPreferredType() == null ? null : r.getPreferredType().name(), r.getNote(), r.getStatus().name(),
                queuePosition, r.getCreatedAt(), r.getDecidedBy(), r.getDecidedAt(), r.getDecisionReason(),
                r.getRoom() == null ? null : r.getRoom().getNumber(), given, r.getSkippedAhead(), differs);
    }
}
