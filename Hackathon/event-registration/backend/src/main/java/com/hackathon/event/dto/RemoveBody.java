package com.hackathon.event.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** An admin removing one participant must say why; the person sees the reason. */
public record RemoveBody(@NotBlank(message = "A reason is required when removing someone") @Size(max = 300, message = "Reason must be at most 300 characters") String reason) {
}
