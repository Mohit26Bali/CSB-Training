package com.hackathon.referral.dto;

import java.time.LocalDateTime;

import com.hackathon.referral.entity.ReferralEvent;

/** privateNote is always null for employees. */
public record EventResponse(Long id, String status, String actorName, String message, String privateNote, LocalDateTime at) {

    public static EventResponse from(ReferralEvent e, boolean recruiter) {
        return new EventResponse(e.getId(), e.getStatus().name(), e.getActorName(), e.getMessage(), recruiter ? e.getPrivateNote() : null, e.getAt());
    }
}
