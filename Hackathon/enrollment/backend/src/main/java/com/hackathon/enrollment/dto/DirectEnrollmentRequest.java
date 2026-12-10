package com.hackathon.enrollment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record DirectEnrollmentRequest(@NotNull(message = "courseId is required") Long courseId, @NotBlank(message = "Choose an employee") String username) {
}
