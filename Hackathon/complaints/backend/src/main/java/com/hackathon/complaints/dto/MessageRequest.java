package com.hackathon.complaints.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** A reply, or (agents only) an internal note when internal is true. */
public record MessageRequest(@NotBlank(message = "Write a message") @Size(max = 1000, message = "Message must be at most 1000 characters") String text,
                             Boolean internal) {

    public boolean isInternal() {
        return Boolean.TRUE.equals(internal);
    }
}
