package com.hackathon.asset.dto;

import java.time.LocalDateTime;

import com.hackathon.asset.entity.AssetEvent;

public record EventResponse(Long id, String type, String actor, LocalDateTime at, String detail) {

    public static EventResponse of(AssetEvent e) {
        return new EventResponse(e.getId(), e.getType().name(), e.getActor(), e.getHappenedAt(), e.getDetail());
    }
}
