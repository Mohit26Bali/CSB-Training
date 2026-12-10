package com.hackathon.visitors.dto;

import java.time.LocalDateTime;

import com.hackathon.visitors.entity.VisitEvent;

public record EventResponse(Long id, String type, String actorName, String note, LocalDateTime at) {

    public static EventResponse from(VisitEvent e) {
        return new EventResponse(e.getId(), e.getType().name(), e.getActorName(), e.getNote(), e.getAt());
    }
}
