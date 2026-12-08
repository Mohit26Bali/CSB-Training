package com.hackathon.parking.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Move an employee to another slot. allowReserved must be true to move into a reserved bay. The reason is optional. */
public record MoveBody(@NotNull(message = "Choose the slot to move to") Long slotId, Boolean allowReserved,
                       @Size(max = 300, message = "Reason must be at most 300 characters") String reason) {
}
