package com.hackathon.expense.entity;

public enum ExpenseStatus {
    PENDING,
    /** A large claim with one approval; a different manager must give the second. */
    AWAITING_SECOND,
    /** Sent back for changes; the owner edits it and it is pending again. */
    RETURNED,
    APPROVED,
    REJECTED,
    PAID,
    WITHDRAWN;

    /** Waiting for a manager to decide. */
    public boolean isDecidable() {
        return this == PENDING || this == AWAITING_SECOND;
    }

    /** The owner may still change or withdraw it. */
    public boolean isEditable() {
        return this == PENDING || this == RETURNED;
    }
}
