package com.hackathon.maintenance.dto;

import jakarta.validation.constraints.NotNull;

/** allowTradeMismatch: must be true to assign a technician whose trade differs from the request's category (a generalist, trade OTHER, is always fine). */
public record AssignBody(@NotNull(message = "Choose a technician") Long technicianId, Boolean allowTradeMismatch) {
}
