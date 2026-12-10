package com.hackathon.procurement.entity;

/**
 * PENDING -> APPROVED or REJECTED; an approved request is then ORDERED and finally DELIVERED. The requester may WITHDRAW a pending
 * request, and a manager may CANCEL an approved or ordered one, which gives its money back to the budget.
 */
public enum RequestStatus {
    PENDING,
    APPROVED,
    REJECTED,
    ORDERED,
    DELIVERED,
    WITHDRAWN,
    CANCELLED;

    /** Approved, ordered or delivered: money the company has committed to spend. */
    public boolean isCommitted() {
        return this == APPROVED || this == ORDERED || this == DELIVERED;
    }
}
