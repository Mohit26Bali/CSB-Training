package com.hackathon.hostel.dto;

import jakarta.validation.constraints.Size;

/** An optional reason, for cancelling a request or ending a stay. The body itself may be left out. */
public record ReasonBody(@Size(max = 300, message = "Reason must be at most 300 characters") String reason) {
}
