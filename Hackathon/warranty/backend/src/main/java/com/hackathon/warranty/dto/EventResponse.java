package com.hackathon.warranty.dto;

import java.time.LocalDateTime;

import com.hackathon.warranty.entity.ClaimEvent;

public record EventResponse(Long id, String type, String actorName, boolean byAgent, String message, LocalDateTime at) {

    public static EventResponse from(ClaimEvent e) {
        return new EventResponse(e.getId(), e.getType().name(), e.getActorName(), e.isByAgent(), e.getMessage(), e.getAt());
    }
}
