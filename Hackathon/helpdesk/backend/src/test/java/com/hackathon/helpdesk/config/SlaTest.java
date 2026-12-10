package com.hackathon.helpdesk.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;

import com.hackathon.helpdesk.entity.Priority;

/** Business hours: Monday to Friday 09:00 to 18:00, except for critical tickets. */
class SlaTest {

    private final Sla sla = new Sla(true, "09:00", "18:00");
    // 11 December 2026 is a Friday
    private static LocalDateTime at(int day, int hour, int minute) {
        return LocalDateTime.of(2026, 12, day, hour, minute);
    }

    @Test
    void aFridayEveningTicketDoesNotRunOutOverTheWeekend() {
        assertEquals(at(14, 16, 0), sla.due(Priority.HIGH, at(11, 17, 0), 0), "one hour on Friday, seven on Monday");
        assertEquals(at(14, 17, 0), sla.due(Priority.HIGH, at(12, 10, 0), 0), "raised on Saturday, counted from Monday 09:00");
    }

    @Test
    void criticalCountsEveryHour() {
        assertEquals(at(12, 2, 0), sla.due(Priority.CRITICAL, at(11, 22, 0), 0));
    }

    @Test
    void daysAreWorkingDays() {
        // medium: 24 working hours is two days and six hours
        assertEquals(at(16, 15, 0), sla.due(Priority.MEDIUM, at(14, 9, 0), 0));
        assertEquals(at(16, 16, 0), sla.due(Priority.MEDIUM, at(14, 9, 0), 60), "a paused hour moves it by an hour");
    }

    @Test
    void timeBetweenCountsOnlyWorkingHours() {
        assertEquals(120, sla.between(Priority.LOW, at(11, 17, 0), at(14, 10, 0)));
        assertEquals(-120, sla.between(Priority.LOW, at(14, 10, 0), at(11, 17, 0)));
        assertEquals(0, sla.between(Priority.LOW, at(12, 9, 0), at(13, 18, 0)));
        assertEquals(65 * 60, sla.between(Priority.CRITICAL, at(11, 17, 0), at(14, 10, 0)));
    }

    @Test
    void whenTurnedOffEverythingIsPlainHoursAndAnEmptyDayIsRefused() {
        assertEquals(at(12, 1, 0), new Sla(false, "09:00", "18:00").due(Priority.HIGH, at(11, 17, 0), 0));
        assertThrows(IllegalStateException.class, () -> new Sla(true, "18:00", "09:00"));
    }
}
