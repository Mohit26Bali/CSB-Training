package com.hackathon.referral.entity;

import java.util.EnumSet;
import java.util.Set;

/**
 * SUBMITTED -> SCREENING -> INTERVIEW -> SELECTED, one step at a time. REJECTED can happen from any stage that is
 * not finished yet. The referrer may withdraw an unfinished one. SELECTED, REJECTED and WITHDRAWN are final.
 */
public enum ReferralStatus {
    SUBMITTED,
    SCREENING,
    INTERVIEW,
    SELECTED,
    REJECTED,
    WITHDRAWN;

    /** The stages this one may move to. */
    public Set<ReferralStatus> next() {
        return switch (this) {
            case SUBMITTED -> EnumSet.of(SCREENING, REJECTED);
            case SCREENING -> EnumSet.of(INTERVIEW, REJECTED);
            case INTERVIEW -> EnumSet.of(SELECTED, REJECTED);
            case SELECTED, REJECTED, WITHDRAWN -> EnumSet.noneOf(ReferralStatus.class);
        };
    }

    public boolean isFinal() {
        return next().isEmpty();
    }
}
