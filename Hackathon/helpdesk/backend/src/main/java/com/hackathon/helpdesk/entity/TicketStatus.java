package com.hackathon.helpdesk.entity;

import java.util.List;

/**
 * OPEN, IN_PROGRESS, WAITING_ON_EMPLOYEE, RESOLVED, CLOSED, and CANCELLED. A resolved ticket can go back to IN_PROGRESS; closed and cancelled
 * ones are final.
 */
public enum TicketStatus {
    OPEN,
    IN_PROGRESS,
    /** Support has asked something; the SLA clock is paused until the employee answers. */
    WAITING_ON_EMPLOYEE,
    RESOLVED,
    CLOSED,
    /** Withdrawn by the employee before anyone started on it. */
    CANCELLED;

    /** The moves an agent can make from here. */
    public List<TicketStatus> next() {
        return switch (this) {
            case OPEN -> List.of(IN_PROGRESS);
            case IN_PROGRESS -> List.of(RESOLVED, WAITING_ON_EMPLOYEE);
            case WAITING_ON_EMPLOYEE -> List.of(IN_PROGRESS, RESOLVED);
            case RESOLVED -> List.of(CLOSED, IN_PROGRESS);
            case CLOSED, CANCELLED -> List.of();
        };
    }

    public boolean isActive() {
        return this == OPEN || this == IN_PROGRESS || this == WAITING_ON_EMPLOYEE;
    }

    public boolean isFinal() {
        return this == CLOSED || this == CANCELLED;
    }
}
