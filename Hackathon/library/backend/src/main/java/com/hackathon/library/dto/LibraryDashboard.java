package com.hackathon.library.dto;

import java.util.List;

/** finesCollected is the older name of finesCharged: the sum of fines charged at return. Nothing records that a fine was paid. */
public record LibraryDashboard(int titles, int copies, int available, long reserved, long issued, long overdue,
                               int finesCollected, List<CategoryCount> byCategory, List<LoanResponse> overdueLoans,
                               int finesCharged, List<LoanResponse> oldestWaiting) {
}
