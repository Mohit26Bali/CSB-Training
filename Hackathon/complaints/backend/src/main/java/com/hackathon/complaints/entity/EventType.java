package com.hackathon.complaints.entity;

public enum EventType {
    FILED,
    ASSIGNED,
    STATUS_CHANGED,
    FEEDBACK,
    /** A message either side can read. */
    REPLY,
    /** An agent's private note; customers never receive it. */
    NOTE,
    /** An agent changed the priority or category. */
    TRIAGED
}
