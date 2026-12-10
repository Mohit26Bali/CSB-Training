package com.hackathon.complaints.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * note: the resolution notes when resolving (mandatory), the question when waiting for the customer (mandatory), the reason when closing
 * early, otherwise an optional remark. confirmNotMine confirms resolving a complaint assigned to someone else.
 */
public record StatusRequest(@NotBlank(message = "Choose a status") String status,
                            @Size(max = 1000, message = "Note must be at most 1000 characters") String note,
                            Boolean confirmNotMine) {
}
