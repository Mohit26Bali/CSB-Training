package com.hackathon.maintenance.dto;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

import com.hackathon.maintenance.entity.MaintenanceRequest;
import com.hackathon.maintenance.entity.RequestStatus;

/**
 * number is the readable reference (MR-3042). For an active request ageDays counts from when it was raised and aging is
 * FRESH (under 2 days), AGING (2 to 4 days) or STALE (5 days or more); finished requests have no aging.
 * dueAt is the target time for its priority, and overdue says an active request is past it. reports counts the residents who reported the same
 * problem (1 plus the duplicates linked to it); duplicateOf names the request this one was closed as a repeat of. residentActions lists
 * what the signed-in resident may do next (CANCEL, NOTE, CONFIRM, REOPEN) and is empty for a manager. similarOpen is only filled when a
 * request has just been reported: how many other active requests already covered the same problem in the same place.
 */
public record RequestResponse(Long id, String number, String category, String description, String location, String priority,
                              String status, String residentUsername, String residentName, Long technicianId,
                              String technicianName, LocalDateTime createdAt, LocalDateTime assignedAt, LocalDateTime startedAt,
                              LocalDateTime resolvedAt, LocalDateTime closedAt, String resolutionNotes, long ageDays,
                              String aging, List<String> allowedNext, LocalDateTime dueAt, boolean overdue, long overdueHours, int reports,
                              String duplicateOf, int reopenCount, boolean tradeMismatch, long similarOpen, List<String> residentActions) {

    public static String numberOf(Long id) {
        return "MR-" + (3000 + id);
    }

    public static String agingOf(MaintenanceRequest r, LocalDateTime now) {
        if (!r.getStatus().isActive()) {
            return null;
        }
        long days = Duration.between(r.getCreatedAt(), now).toDays();
        return days >= 5 ? "STALE" : days >= 2 ? "AGING" : "FRESH";
    }

    /** The manager's view of a request. */
    public static RequestResponse from(MaintenanceRequest r, LocalDateTime now) {
        return of(r, now, true, List.of(), 0);
    }

    /** forManager is false for a resident: they do not see the trade-mismatch note, and get their own next steps instead. */
    public static RequestResponse of(MaintenanceRequest r, LocalDateTime now, boolean forManager, List<String> residentActions, long similarOpen) {
        long age = r.getStatus().isActive() ? Duration.between(r.getCreatedAt(), now).toDays() : 0;
        boolean overdue = r.getStatus().isActive() && r.getDueAt() != null && now.isAfter(r.getDueAt());
        RequestStatus status = r.getStatus();
        return new RequestResponse(r.getId(), numberOf(r.getId()), r.getCategory().name(), r.getDescription(), r.getLocation(),
                r.getPriority().name(), status.name(), r.getResident().getUsername(), r.getResident().getFullname(),
                r.getTechnician() == null ? null : r.getTechnician().getId(),
                r.getTechnician() == null ? null : r.getTechnician().getName(), r.getCreatedAt(), r.getAssignedAt(),
                r.getStartedAt(), r.getResolvedAt(), r.getClosedAt(), r.getResolutionNotes(), age, agingOf(r, now),
                status.next().stream().map(RequestStatus::name).toList(), r.getDueAt(), overdue,
                overdue ? Duration.between(r.getDueAt(), now).toHours() : 0, r.getReports(),
                r.getDuplicateOfId() == null ? null : numberOf(r.getDuplicateOfId()), r.getReopenCount(),
                forManager && r.isTradeMismatch(), similarOpen, residentActions);
    }
}
