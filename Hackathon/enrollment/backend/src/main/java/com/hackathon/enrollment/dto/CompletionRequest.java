package com.hackathon.enrollment.dto;

import jakarta.validation.constraints.NotNull;

public record CompletionRequest(@NotNull(message = "Say whether they completed it") Boolean completed) {
}
