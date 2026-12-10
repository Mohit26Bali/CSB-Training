package com.hackathon.expense.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record NoteRequest(@NotBlank(message = "Say what needs changing") @Size(max = 255, message = "Note must be at most 255 characters") String note) {
}
