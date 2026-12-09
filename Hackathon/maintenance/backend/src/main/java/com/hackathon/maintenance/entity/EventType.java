package com.hackathon.maintenance.entity;

/** What happened to a request. Stored as text, so adding a kind never needs a schema change. */
public enum EventType {
    REPORTED,
    ASSIGNED,
    REASSIGNED,
    STARTED,
    RESOLVED,
    REOPENED,
    CLOSED,
    CANCELLED,
    NOTE,
    /** This request was closed as a duplicate of another. */
    DUPLICATE_OF,
    /** Another request was closed as a duplicate of this one. */
    DUPLICATE_FOUND
}
