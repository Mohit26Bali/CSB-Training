package com.hackathon.parking.dto;

import java.time.LocalDateTime;
import java.util.List;

/**
 * A bay is usable when it is available, or reserved and held (the admin confirmed it). occupied, free and occupancyPercent count
 * usable bays only, so occupancy cannot pass 100%. reserved counts reserved bays nobody holds; reservedInUse counts those that
 * are held. oldestPendingAt is when the longest-waiting request was sent.
 */
public record ParkingDashboard(int slots, int occupied, int free, int reserved, int maintenance, int occupancyPercent,
                               long pendingRequests, List<FloorStats> byFloor, int reservedInUse, LocalDateTime oldestPendingAt) {
}
