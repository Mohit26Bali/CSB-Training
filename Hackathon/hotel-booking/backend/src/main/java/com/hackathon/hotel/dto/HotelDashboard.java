package com.hackathon.hotel.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * revenueThisMonth is the older name of bookedThisMonth: confirmed stays that check in this month, whether or not they have happened yet.
 * completedThisMonth is the total of confirmed stays that have already checked out this month.
 */
public record HotelDashboard(int rooms, int activeRooms, int occupiedTonight, int occupancyPercent, int arrivalsToday, int departuresToday,
                             long pendingBookings, BigDecimal revenueThisMonth, List<TypeStats> byType, List<BookingResponse> nextArrivals,
                             BigDecimal bookedThisMonth, BigDecimal completedThisMonth) {
}
