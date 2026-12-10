package com.hackathon.warranty.dto;

import java.util.List;

/** One claim with its history. earlierClaims lists other claims for the same product, for agents only. */
public record ClaimDetail(ClaimResponse claim, List<EventResponse> events, List<ClaimResponse> earlierClaims) {
}
