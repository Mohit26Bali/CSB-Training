package com.hackathon.hostel.dto;

import java.time.LocalDateTime;
import java.util.List;

/**
 * beds, occupied, free, occupancyPercent and byType count open rooms only, so occupancy cannot pass 100%. Students who still live in a
 * room that is closed are counted separately in residentsInClosedRooms. oldestPendingAt is when the longest-waiting request was sent.
 */
public record HostelDashboard(int rooms, int beds, int occupied, int free, int occupancyPercent, long pendingRequests,
                              int fullRooms, List<TypeOccupancy> byType, int closedRooms, int residentsInClosedRooms,
                              LocalDateTime oldestPendingAt) {
}
