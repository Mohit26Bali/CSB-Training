package com.hackathon.parking.dto;

/** slots counts every bay on the floor; occupied and free count usable bays only (see ParkingDashboard). */
public record FloorStats(int floor, int slots, int occupied, int free, int reserved, int maintenance) {
}
