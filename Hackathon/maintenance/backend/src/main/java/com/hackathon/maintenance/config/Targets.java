package com.hackathon.maintenance.config;

import java.time.LocalDateTime;
import java.util.EnumMap;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.hackathon.maintenance.entity.Priority;

/** How long each priority is allowed to take (app.targets.*-hours). A due date is worked out once, when a request is reported. */
@Component
public class Targets {

    private final Map<Priority, Integer> hours = new EnumMap<>(Priority.class);
    private final int reopenDays;

    public Targets(@Value("${app.targets.emergency-hours:4}") int emergency, @Value("${app.targets.high-hours:24}") int high,
                   @Value("${app.targets.medium-hours:72}") int medium, @Value("${app.targets.low-hours:168}") int low,
                   @Value("${app.reopen-days:7}") int reopenDays) {
        hours.put(Priority.EMERGENCY, emergency);
        hours.put(Priority.HIGH, high);
        hours.put(Priority.MEDIUM, medium);
        hours.put(Priority.LOW, low);
        this.reopenDays = reopenDays;
    }

    public LocalDateTime dueAt(Priority priority, LocalDateTime reportedAt) {
        return reportedAt.plusHours(hours.get(priority));
    }

    public int hoursFor(Priority priority) {
        return hours.get(priority);
    }

    public int reopenDays() {
        return reopenDays;
    }
}
