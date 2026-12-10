package com.hackathon.procurement.dto;

import jakarta.validation.constraints.Size;

/** Why a request is withdrawn (optional) or cancelled (required). */
public record CancelRequest(@Size(max = 255, message = "Reason must be at most 255 characters") String reason) {
}
