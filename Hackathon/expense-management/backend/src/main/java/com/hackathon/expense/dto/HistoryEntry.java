package com.hackathon.expense.dto;

import java.time.LocalDateTime;

public record HistoryEntry(String status, String actor, String note, LocalDateTime at) {
}
