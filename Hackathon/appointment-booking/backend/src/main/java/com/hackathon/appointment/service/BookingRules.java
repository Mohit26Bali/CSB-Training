package com.hackathon.appointment.service;

import java.time.LocalDateTime;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** The numbers behind the booking rules, in one place. */
@Component
public class BookingRules {

    private final int minLeadMinutes;
    private final int maxUpcoming;
    private final int maxPerProvider;
    private final int expireAfterHours;
    private final int expireBeforeStartHours;

    public BookingRules(@Value("${app.booking.min-lead-minutes:60}") int minLeadMinutes,
                        @Value("${app.booking.max-upcoming:5}") int maxUpcoming,
                        @Value("${app.booking.max-per-provider:2}") int maxPerProvider,
                        @Value("${app.booking.expire-after-hours:24}") int expireAfterHours,
                        @Value("${app.booking.expire-before-start-hours:2}") int expireBeforeStartHours) {
        this.minLeadMinutes = minLeadMinutes;
        this.maxUpcoming = maxUpcoming;
        this.maxPerProvider = maxPerProvider;
        this.expireAfterHours = expireAfterHours;
        this.expireBeforeStartHours = expireBeforeStartHours;
    }

    public int minLeadMinutes() {
        return minLeadMinutes;
    }

    public int maxUpcoming() {
        return maxUpcoming;
    }

    public int maxPerProvider() {
        return maxPerProvider;
    }

    /** The earliest start that can still be booked. */
    public LocalDateTime earliestStart(LocalDateTime now) {
        return now.plusMinutes(minLeadMinutes);
    }

    /**
     * When an unanswered request made now for a time starting then is released: after a day, or two hours before it starts, whichever
     * is first. A request made closer than that keeps until it starts, so it is not expired the moment it is made.
     */
    public LocalDateTime expiresAt(LocalDateTime now, LocalDateTime start) {
        LocalDateTime byAge = now.plusHours(expireAfterHours);
        LocalDateTime byStart = start.minusHours(expireBeforeStartHours);
        LocalDateTime first = byAge.isBefore(byStart) ? byAge : byStart;
        return first.isAfter(now) ? first : start;
    }
}
