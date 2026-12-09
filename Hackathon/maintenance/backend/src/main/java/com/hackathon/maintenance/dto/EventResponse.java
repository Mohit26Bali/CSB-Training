package com.hackathon.maintenance.dto;

import java.time.LocalDateTime;

import com.hackathon.maintenance.entity.RequestEvent;

/** One line of a request's history. A resident never receives internal notes or reassignments (see MaintenanceService.events). */
public record EventResponse(Long id, String type, LocalDateTime at, String actorName, String actorRole, String fromStatus, String toStatus,
                            String fromTechnician, String toTechnician, String note, boolean internal) {

    public static EventResponse from(RequestEvent e) {
        return new EventResponse(e.getId(), e.getType().name(), e.getAt(), e.getActorName(), e.getActorRole(), e.getFromStatus(), e.getToStatus(),
                e.getFromTechnician(), e.getToTechnician(), e.getNote(), e.isInternal());
    }
}
