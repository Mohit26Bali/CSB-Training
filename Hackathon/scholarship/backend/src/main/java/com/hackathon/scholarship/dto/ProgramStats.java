package com.hackathon.scholarship.dto;

import java.math.BigDecimal;

/** total counts live applications (not withdrawn ones); withdrawn is counted separately. awardedAmount adds up what each approval promised. */
public record ProgramStats(Long programId, String name, long total, long submitted, long approved, long rejected,
                           double averageScore, BigDecimal awardedAmount, long withdrawn, Integer awards) {
}
