package com.hackathon.asset.entity;

public enum AssetStatus {
    AVAILABLE,
    ASSIGNED,
    RETURN_REQUESTED,
    IN_REPAIR,
    RETIRED,
    /** Gone for good (lost or stolen). An admin can mark it found again. */
    LOST
}
