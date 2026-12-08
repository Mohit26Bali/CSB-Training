package com.hackathon.event.dto;

import jakarta.validation.constraints.Size;

/** An optional reason, for cancelling a registration or an event. The body itself may be left out. */
public record ReasonBody(@Size(max = 300, message = "Reason must be at most 300 characters") String reason) {
}
