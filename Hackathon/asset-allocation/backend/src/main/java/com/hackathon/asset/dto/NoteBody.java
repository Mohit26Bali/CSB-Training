package com.hackathon.asset.dto;

import jakarta.validation.constraints.Size;

/** An optional explanation: why an assignment is cancelled, a return withdrawn, an asset lost or found. */
public record NoteBody(@Size(max = 300, message = "Note must be at most 300 characters") String note) {
}
