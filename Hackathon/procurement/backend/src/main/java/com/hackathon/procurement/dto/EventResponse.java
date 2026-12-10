package com.hackathon.procurement.dto;

import java.time.LocalDateTime;

import com.hackathon.procurement.entity.RequestEvent;

public record EventResponse(Long id, String type, String actorName, String note, LocalDateTime at) {

    public static EventResponse from(RequestEvent e) {
        return new EventResponse(e.getId(), e.getType().name(), e.getActorName(), e.getNote(), e.getAt());
    }
}
