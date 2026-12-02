package com.hackathon.leave.dto;

/** How many pending requests this manager could decide (their own do not count). */
public record PendingSummary(long pending) {
}
