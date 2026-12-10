package com.hackathon.enrollment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ReasonRequest(@NotBlank(message = "Give a reason") @Size(max = 300, message = "Reason must be at most 300 characters") String reason) {
}
