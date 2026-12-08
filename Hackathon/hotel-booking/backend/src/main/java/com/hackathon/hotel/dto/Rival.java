package com.hackathon.hotel.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** Another request (or, for conflictsWith, a confirmed stay) for the same room on overlapping nights. */
public record Rival(String number, String guestName, LocalDate checkIn, LocalDate checkOut, LocalDateTime requestedAt) {
}
