package com.hackathon.asset.entity;

/** What happened to an asset. Every change is recorded with who did it and when. */
public enum EventType {
    REGISTERED,
    EDITED,
    STATUS_CHANGED,
    ASSIGNED,
    RETURN_REQUESTED,
    RETURN_WITHDRAWN,
    CHECKED_IN,
    TRANSFERRED,
    CANCELLED,
    DUE_DATE_CHANGED,
    LOST,
    FOUND
}
