package com.hackathon.complaints.config;

import java.time.LocalDateTime;

import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import com.hackathon.complaints.entity.Priority;

/** How long the desk has, by priority, to answer a complaint first and to resolve it. */
@Component
public class Targets {

    private final Environment env;

    public Targets(Environment env) {
        this.env = env;
    }

    public LocalDateTime responseDue(Priority priority, LocalDateTime from) {
        return from.plusHours(hours("response", priority));
    }

    public LocalDateTime resolutionDue(Priority priority, LocalDateTime from) {
        return from.plusHours(hours("resolution", priority));
    }

    public int hours(String kind, Priority priority) {
        int fallback = kind.equals("response")
                ? switch (priority) { case URGENT -> 2; case HIGH -> 8; case MEDIUM -> 24; case LOW -> 48; }
                : switch (priority) { case URGENT -> 24; case HIGH -> 72; case MEDIUM -> 120; case LOW -> 240; };
        return env.getProperty("app.targets." + kind + "." + priority.name().toLowerCase(), Integer.class, fallback);
    }

    public int reopenDays() {
        return env.getProperty("app.reopen-days", Integer.class, 7);
    }
}
