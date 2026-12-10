package com.hackathon.warranty.dto;

import java.time.LocalDate;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** The smaller things sent about a claim. */
public final class ClaimActions {

    private ClaimActions() {
    }

    public record Message(@Size(max = 1000, message = "Message must be at most 1000 characters") String text) {
    }

    public record Withdraw(@Size(max = 255, message = "Reason must be at most 255 characters") String reason) {
    }

    public record Priority(String priority) {
    }

    /** What the proof of purchase really shows. */
    public record Warranty(
            @NotNull(message = "Purchase date is required") LocalDate purchaseDate,
            @NotNull(message = "Warranty period is required")
            @Min(value = 1, message = "Warranty must be at least 1 month")
            @Max(value = 60, message = "Warranty can be at most 60 months") Integer warrantyMonths,
            @Size(max = 500, message = "Note must be at most 500 characters") String note) {
    }
}
