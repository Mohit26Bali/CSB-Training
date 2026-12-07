package com.hackathon.library.dto;

import jakarta.validation.constraints.Size;

/** The reason the desk gives when it cancels a reservation; the member sees it. */
public record ReasonBody(@Size(max = 300, message = "Reason must be at most 300 characters") String reason) {
}
