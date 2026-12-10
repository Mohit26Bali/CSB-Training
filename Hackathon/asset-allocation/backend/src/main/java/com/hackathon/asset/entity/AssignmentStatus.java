package com.hackathon.asset.entity;

public enum AssignmentStatus {
    ASSIGNED,
    RETURN_REQUESTED,
    /** Checked in by an admin. */
    RETURNED,
    /** Handed on to another employee in one step; the new holder has a new assignment. */
    TRANSFERRED,
    /** Handed over by mistake and taken back soon after; the employee never really held it. */
    CANCELLED,
    /** Never came back. */
    LOST;

    public boolean isOpen() {
        return this == ASSIGNED || this == RETURN_REQUESTED;
    }
}
