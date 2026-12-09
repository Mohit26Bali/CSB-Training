package com.hackathon.maintenance.dto;

import java.util.Map;

/** For the tabs of the queue: how many requests are in each status (every status is present), how many need attention, and how many are overdue. */
public record QueueCounts(Map<String, Long> byStatus, long needsAttention, long overdue) {
}
