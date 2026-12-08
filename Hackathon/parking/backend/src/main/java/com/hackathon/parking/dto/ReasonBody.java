package com.hackathon.parking.dto;

import jakarta.validation.constraints.Size;

/** An optional reason, for cancelling a request or releasing a slot. The body itself may be left out. */
public record ReasonBody(@Size(max = 300, message = "Reason must be at most 300 characters") String reason) {
}
