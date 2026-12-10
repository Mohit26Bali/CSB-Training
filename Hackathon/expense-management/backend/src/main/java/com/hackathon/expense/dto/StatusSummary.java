package com.hackathon.expense.dto;

import java.math.BigDecimal;

/**
 * How many claims are in each state and what they add up to. pending includes those waiting for a second approval; approved includes those
 * already paid.
 */
public record StatusSummary(long pendingCount, BigDecimal pendingAmount, long approvedCount,
                            BigDecimal approvedAmount, long rejectedCount, BigDecimal rejectedAmount,
                            long paidCount, BigDecimal paidAmount, long returnedCount) {
}
