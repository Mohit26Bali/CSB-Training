package com.hackathon.visitors.dto;

import com.hackathon.visitors.entity.IdType;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** What security sends. */
public final class GateRequests {

    private static final String LAST4 = "^$|^[A-Za-z0-9]{4}$";

    private GateRequests() {
    }

    /** Identification is optional; if given, both the kind and the last four characters. */
    public record CheckIn(IdType idType, @Pattern(regexp = LAST4, message = "Enter the last 4 characters only") String idLast4) {
    }

    public record CheckOut(@Size(max = 255, message = "Note must be at most 255 characters") String note) {
    }

    public record Refuse(@Size(max = 255, message = "Reason must be at most 255 characters") String reason) {
    }

    /** Someone at the gate without an invitation. */
    public record WalkIn(
            @NotBlank(message = "Visitor name is required") @Size(max = 100, message = "Name must be at most 100 characters") String visitorName,
            @NotBlank(message = "Visitor phone is required") @Pattern(regexp = "^$|^[+]?[0-9 ()-]{7,20}$", message = "Enter a valid phone number") String phone,
            @Size(max = 100, message = "Company must be at most 100 characters") String company,
            @NotBlank(message = "Purpose of the visit is required") @Size(max = 200, message = "Purpose must be at most 200 characters") String purpose,
            @NotBlank(message = "Choose who they are here to see") String hostUsername,
            IdType idType,
            @Pattern(regexp = LAST4, message = "Enter the last 4 characters only") String idLast4) {
    }
}
