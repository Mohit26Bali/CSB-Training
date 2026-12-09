package com.hackathon.maintenance.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** A manager's note. internal (the default for a manager's own memo is false) keeps it from the resident. */
public record ManagerNoteBody(@NotBlank(message = "Write the note") @Size(max = 1000, message = "A note must be at most 1000 characters") String text,
                              Boolean internal) {
}
