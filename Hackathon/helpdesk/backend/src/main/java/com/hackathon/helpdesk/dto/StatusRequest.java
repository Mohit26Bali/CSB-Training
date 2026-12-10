package com.hackathon.helpdesk.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * note: the resolution when resolving (mandatory), the question when waiting for the employee (mandatory), the reason when closing early,
 * otherwise an optional remark kept in the history. confirmNotMine confirms resolving a colleague's ticket.
 */
public record StatusRequest(@NotBlank(message = "Choose a status") String status,
                            @Size(max = 1000, message = "Note must be at most 1000 characters") String note,
                            Boolean confirmNotMine) {
}
