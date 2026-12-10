package com.hackathon.appointment.dto;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** The smaller request and response shapes of rescheduling, outcomes, weekly hours, blocked days and administration. */
public final class PracticeBodies {

    private PracticeBodies() {
    }

    public record Reschedule(@NotNull(message = "Choose a new time") Long slotId) {
    }

    public record Outcome(@NotBlank(message = "Choose completed or no-show") String outcome) {
    }

    public record Hour(
            @NotNull(message = "Choose a day") @Min(value = 1, message = "Choose a day") @Max(value = 7, message = "Choose a day") Integer dayOfWeek,
            @NotNull(message = "From time is required") LocalTime fromTime,
            @NotNull(message = "To time is required") LocalTime toTime,
            @NotNull(message = "Length is required") @Min(value = 15, message = "A slot is at least 15 minutes")
            @Max(value = 180, message = "A slot is at most 180 minutes") Integer minutes) {
    }

    public record Hours(@NotNull @Size(max = 28, message = "At most 28 blocks") List<@Valid Hour> hours) {
    }

    public record Generate(@NotNull(message = "Choose how many weeks") @Min(value = 1, message = "At least 1 week")
                           @Max(value = 8, message = "At most 8 weeks") Integer weeks) {
    }

    public record Generated(int created, int skipped) {
    }

    public record Block(@NotNull(message = "Date is required") LocalDate date,
                        @NotBlank(message = "Say why, so the customers can be told") @Size(max = 300, message = "Reason must be at most 300 characters") String reason) {
    }

    public record Blocked(Long id, LocalDate date, String reason, int cancelled) {
    }

    public record NewProvider(
            @NotBlank(message = "Username is required") @Size(min = 3, max = 30, message = "Username must be 3 to 30 characters")
            @Pattern(regexp = "[A-Za-z0-9._-]*", message = "Username may contain only letters, digits, '.', '_' and '-'") String username,
            @NotBlank(message = "Full name is required") @Size(max = 100, message = "Full name must be at most 100 characters") String fullname,
            @NotBlank(message = "Password is required") @Size(min = 8, max = 72, message = "Password must be 8 to 72 characters") String password,
            @NotBlank(message = "Title is required") @Size(max = 60, message = "Title must be at most 60 characters") String title,
            @Size(max = 400, message = "Description must be at most 400 characters") String description,
            @Size(max = 100, message = "Location must be at most 100 characters") String location) {
    }

    public record Enabled(@NotNull Boolean enabled) {
    }

    public record AdminProvider(Long id, String username, String name, String title, String location, boolean enabled, long upcoming) {
    }
}
