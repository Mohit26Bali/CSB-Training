package com.hackathon.maintenance.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** A resident adding a detail to their own active request. */
public record NoteBody(@NotBlank(message = "Write the note") @Size(max = 1000, message = "A note must be at most 1000 characters") String text) {
}
