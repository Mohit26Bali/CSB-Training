package com.hackathon.event.dto;

import jakarta.validation.constraints.NotNull;

/**
 * joinWaitlist: only used when the event is full; without it a full event is refused. allowOverlap: must be true to take a seat at
 * an event that overlaps one the employee already holds; without it the request is refused and the other event is named.
 */
public record RegistrationRequest(@NotNull(message = "Choose an event") Long eventId, Boolean joinWaitlist, Boolean allowOverlap) {

    public RegistrationRequest(Long eventId, Boolean joinWaitlist) {
        this(eventId, joinWaitlist, null);
    }
}
