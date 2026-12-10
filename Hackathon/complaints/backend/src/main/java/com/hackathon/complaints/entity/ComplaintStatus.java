package com.hackathon.complaints.entity;

import java.util.List;

/**
 * OPEN, IN_PROGRESS, WAITING_ON_CUSTOMER, RESOLVED, CLOSED, and WITHDRAWN. A resolved complaint can go back to IN_PROGRESS; closed and
 * withdrawn ones are final.
 */
public enum ComplaintStatus {
    OPEN,
    IN_PROGRESS,
    /** The desk has asked something; the resolution clock is paused until the customer answers. */
    WAITING_ON_CUSTOMER,
    RESOLVED,
    CLOSED,
    /** Taken back by the customer before anyone started on it. */
    WITHDRAWN;

    /** The moves an agent can make from here. */
    public List<ComplaintStatus> next() {
        return switch (this) {
            case OPEN -> List.of(IN_PROGRESS);
            case IN_PROGRESS -> List.of(WAITING_ON_CUSTOMER, RESOLVED);
            case WAITING_ON_CUSTOMER -> List.of(IN_PROGRESS, RESOLVED);
            case RESOLVED -> List.of(CLOSED, IN_PROGRESS);
            case CLOSED, WITHDRAWN -> List.of();
        };
    }

    public boolean isActive() {
        return this == OPEN || this == IN_PROGRESS || this == WAITING_ON_CUSTOMER;
    }

    public boolean isFinished() {
        return this == RESOLVED || this == CLOSED;
    }
}
