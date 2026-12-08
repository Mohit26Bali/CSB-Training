package com.hackathon.parking.dto;

import jakarta.validation.constraints.NotNull;

/** allowReserved must be true to give a reserved bay; without it a reserved bay is refused, as before. */
public record ApproveBody(@NotNull(message = "Choose a slot to allocate") Long slotId, Boolean allowReserved) {
}
