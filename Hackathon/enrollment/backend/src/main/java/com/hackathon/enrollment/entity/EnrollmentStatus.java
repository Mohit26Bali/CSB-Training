package com.hackathon.enrollment.entity;

public enum EnrollmentStatus {
    /** Waiting for an admin's decision. */
    PENDING,
    /** The course was full: queued in the order asked. A freed seat moves the first one to PENDING. */
    WAITLISTED,
    APPROVED,
    REJECTED,
    /** Withdrawn by the employee, removed by an admin, or closed with the course. */
    CANCELLED,
    /** Attended after the course started. */
    COMPLETED,
    ABSENT;

    /** Holds one of the course's seats. */
    public boolean takesSeat() {
        return this == APPROVED || this == COMPLETED || this == ABSENT;
    }

    /** Over without a seat, so the employee may ask again. */
    public boolean mayAskAgain() {
        return this == REJECTED || this == CANCELLED;
    }
}
