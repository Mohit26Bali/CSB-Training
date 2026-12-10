package com.hackathon.asset.dto;

import java.time.LocalDate;

import jakarta.validation.constraints.NotNull;

public record DueBody(@NotNull(message = "Choose a due date") LocalDate dueDate) {
}
