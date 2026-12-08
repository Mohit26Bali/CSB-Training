package com.hackathon.hostel.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Move a resident to another room. The reason is optional and is kept with the old stay. */
public record MoveBody(@NotNull(message = "Choose the room to move to") Long roomId,
                       @Size(max = 300, message = "Reason must be at most 300 characters") String reason) {
}
