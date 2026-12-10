package com.hackathon.referral.dto;

import java.util.List;

/** One referral with its history. otherReferrals is empty for employees. */
public record ReferralDetail(ReferralResponse referral, List<EventResponse> events, List<OtherReferral> otherReferrals) {
}
