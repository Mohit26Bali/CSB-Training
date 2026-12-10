package com.hackathon.appointment.entity;

public enum AppointmentStatus {
    PENDING,
    CONFIRMED,
    CANCELLED,
    /** A request nobody answered in time: the slot is on offer again. */
    EXPIRED,
    COMPLETED,
    NO_SHOW
}
