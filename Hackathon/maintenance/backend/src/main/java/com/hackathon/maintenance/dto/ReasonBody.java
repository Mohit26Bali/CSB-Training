package com.hackathon.maintenance.dto;

import jakarta.validation.constraints.Size;

/** A reason for cancelling (optional) or reopening (required, checked by the service). */
public record ReasonBody(@Size(max = 1000, message = "The reason must be at most 1000 characters") String reason) {
}
