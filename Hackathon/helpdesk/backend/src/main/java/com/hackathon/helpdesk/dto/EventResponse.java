package com.hackathon.helpdesk.dto;

import java.time.LocalDateTime;

import com.hackathon.helpdesk.entity.TicketEvent;

public record EventResponse(Long id, String type, String actorName, String actorRole, String note, LocalDateTime at) {

    public static EventResponse from(TicketEvent e) {
        return new EventResponse(e.getId(), e.getType().name(), e.getActor().getFullname(), e.getActor().getRole().name(), e.getNote(), e.getHappenedAt());
    }
}
