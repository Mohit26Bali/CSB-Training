package com.hackathon.asset.dto;

import java.time.LocalDate;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** allowPoor confirms that an asset in poor condition is to be handed out anyway. */
public record AssignBody(
        @NotBlank(message = "Choose an employee") String employeeUsername,
        LocalDate dueDate,
        @Size(max = 300, message = "Note must be at most 300 characters") String note,
        Boolean allowPoor) {

    public AssignBody(String employeeUsername, LocalDate dueDate, String note) {
        this(employeeUsername, dueDate, note, null);
    }

    public boolean poorConfirmed() {
        return Boolean.TRUE.equals(allowPoor);
    }
}
