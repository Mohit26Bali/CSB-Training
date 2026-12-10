package com.hackathon.appointment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ProfileBody(
        @NotBlank(message = "Title is required") @Size(max = 60, message = "Title must be at most 60 characters") String title,
        @Size(max = 400, message = "Description must be at most 400 characters") String description,
        @Size(max = 100, message = "Location must be at most 100 characters") String location,
        @jakarta.validation.constraints.Min(value = 0, message = "Notice cannot be negative")
        @jakarta.validation.constraints.Max(value = 72, message = "Notice is at most 72 hours") Integer noticeHours) {

    /** Leaves the notice period as it is. */
    public ProfileBody(String title, String description, String location) {
        this(title, description, location, null);
    }
}
