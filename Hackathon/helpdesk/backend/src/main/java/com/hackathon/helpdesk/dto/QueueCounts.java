package com.hackathon.helpdesk.dto;

import java.util.Map;

public record QueueCounts(Map<String, Long> byStatus, long total, long active, long overdue, long mine, long unassigned) {
}
