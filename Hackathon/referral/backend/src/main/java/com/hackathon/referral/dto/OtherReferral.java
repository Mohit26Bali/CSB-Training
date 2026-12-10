package com.hackathon.referral.dto;

/** The same candidate referred for another job. Recruiters only. */
public record OtherReferral(Long id, String number, String jobTitle, String status) {
}
