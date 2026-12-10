package com.hackathon.referral.dto;

import jakarta.validation.constraints.Size;

public record WithdrawRequest(@Size(max = 255, message = "Reason must be at most 255 characters") String reason) {
}
