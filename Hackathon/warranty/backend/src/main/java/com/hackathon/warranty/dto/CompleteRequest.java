package com.hackathon.warranty.dto;

import jakarta.validation.constraints.Size;

/** What the agent did: both are needed to finish a claim. */
public record CompleteRequest(@Size(max = 500, message = "Note must be at most 500 characters") String resolutionNote, String outcome) {
}
