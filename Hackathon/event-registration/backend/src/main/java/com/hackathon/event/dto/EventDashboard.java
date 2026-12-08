package com.hackathon.event.dto;

import java.util.List;

/** fullEvents, drafts and startingThisWeek say what needs attention: published upcoming events with no seat left, unpublished drafts, and events starting in the next seven days. */
public record EventDashboard(long totalEvents, long upcomingPublished, long confirmedSeats, long waitlisted,
                             List<EventStats> events, long fullEvents, long drafts, long startingThisWeek) {
}
