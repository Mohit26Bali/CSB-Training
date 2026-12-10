package com.hackathon.complaints.dto;

import jakarta.validation.constraints.Size;

public record ReasonRequest(@Size(max = 1000, message = "Reason must be at most 1000 characters") String reason) {
}
