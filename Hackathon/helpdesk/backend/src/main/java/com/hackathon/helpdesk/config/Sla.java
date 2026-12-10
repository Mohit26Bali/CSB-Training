package com.hackathon.helpdesk.config;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.LocalTime;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.hackathon.helpdesk.entity.Priority;

/**
 * How SLA time passes. Critical tickets count every minute. The others, when business hours are on, only count Monday to Friday between the
 * start and end of the working day, so a ticket raised on Friday evening does not run out over the weekend.
 */
@Component
public class Sla {

    private final boolean businessHours;
    private final LocalTime start;
    private final LocalTime end;

    public Sla(@Value("${app.sla.business-hours:true}") boolean businessHours, @Value("${app.sla.day-start:09:00}") String start,
               @Value("${app.sla.day-end:18:00}") String end) {
        this.businessHours = businessHours;
        this.start = LocalTime.parse(start);
        this.end = LocalTime.parse(end);
        if (!this.end.isAfter(this.start)) {
            throw new IllegalStateException("app.sla.day-end must be after app.sla.day-start");
        }
    }

    private boolean roundTheClock(Priority priority) {
        return !businessHours || priority == Priority.CRITICAL;
    }

    private static boolean workday(LocalDateTime t) {
        return t.getDayOfWeek() != DayOfWeek.SATURDAY && t.getDayOfWeek() != DayOfWeek.SUNDAY;
    }

    /** The moment that is this many counted minutes after "from". */
    public LocalDateTime add(Priority priority, LocalDateTime from, long minutes) {
        if (roundTheClock(priority)) {
            return from.plusMinutes(minutes);
        }
        LocalDateTime at = from;
        long left = Math.max(0, minutes);
        while (true) {
            LocalDateTime open = at.toLocalDate().atTime(start);
            LocalDateTime close = at.toLocalDate().atTime(end);
            if (!workday(at) || !at.isBefore(close)) {
                at = at.toLocalDate().plusDays(1).atTime(start);
                continue;
            }
            if (at.isBefore(open)) {
                at = open;
            }
            long today = Duration.between(at, close).toMinutes();
            if (left <= today) {
                return at.plusMinutes(left);
            }
            left -= today;
            at = at.toLocalDate().plusDays(1).atTime(start);
        }
    }

    /** Counted minutes from "from" to "to"; negative when "to" is earlier. */
    public long between(Priority priority, LocalDateTime from, LocalDateTime to) {
        if (to.isBefore(from)) {
            return -between(priority, to, from);
        }
        if (roundTheClock(priority)) {
            return Duration.between(from, to).toMinutes();
        }
        long total = 0;
        for (var day = from.toLocalDate(); !day.isAfter(to.toLocalDate()); day = day.plusDays(1)) {
            if (!workday(day.atStartOfDay())) {
                continue;
            }
            LocalDateTime open = day.atTime(start);
            LocalDateTime close = day.atTime(end);
            LocalDateTime a = from.isAfter(open) ? from : open;
            LocalDateTime b = to.isBefore(close) ? to : close;
            if (b.isAfter(a)) {
                total += Duration.between(a, b).toMinutes();
            }
        }
        return total;
    }

    /** The deadline for a ticket whose clock started at "from" and has been paused for the given minutes. */
    public LocalDateTime due(Priority priority, LocalDateTime from, long pausedMinutes) {
        return add(priority, from, priority.getSlaHours() * 60L + pausedMinutes);
    }
}
