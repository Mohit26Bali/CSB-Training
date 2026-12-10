package com.hackathon.warranty.entity;

/**
 * PENDING -> APPROVED or REJECTED; an approved claim goes IN_REPAIR and then COMPLETED. An agent may ask a question first (NEEDS_INFO,
 * until the customer replies), and the customer may withdraw a claim that is not yet decided.
 */
public enum ClaimStatus {
    PENDING,
    APPROVED,
    REJECTED,
    IN_REPAIR,
    COMPLETED,
    NEEDS_INFO,
    WITHDRAWN;

    /** A claim that is still open: it blocks another claim for the same product. */
    public boolean isActive() {
        return this == PENDING || this == NEEDS_INFO || this == APPROVED || this == IN_REPAIR;
    }
}
