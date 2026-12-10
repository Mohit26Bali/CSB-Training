package com.hackathon.expense.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

import com.hackathon.expense.entity.Expense;

/** receiptRequired means it cannot be approved without a file. possibleDuplicate: the same person claimed the same thing again. */
public record ExpenseResponse(Long id, String employeeUsername, String employeeName, LocalDate expenseDate,
                              String category, String categoryLabel, BigDecimal amount, String description,
                              String status, LocalDateTime submittedAt, String decidedBy, LocalDateTime decidedAt,
                              String rejectionReason, String managerNote, String firstApprovedBy, String paidBy,
                              LocalDateTime paidAt, String paymentReference, boolean hasReceipt, boolean receiptRequired,
                              boolean possibleDuplicate, boolean canEdit) {

    public static ExpenseResponse from(Expense e, boolean hasReceipt, boolean receiptRequired, boolean possibleDuplicate) {
        return new ExpenseResponse(e.getId(), e.getEmployee().getUsername(), e.getEmployee().getFullname(),
                e.getExpenseDate(), e.getCategory().name(), e.getCategory().getLabel(), e.getAmount(),
                e.getDescription(), e.getStatus().name(), e.getSubmittedAt(), e.getDecidedBy(), e.getDecidedAt(),
                e.getRejectionReason(), e.getManagerNote(), e.getFirstApprovedBy(), e.getPaidBy(), e.getPaidAt(), e.getPaymentReference(),
                hasReceipt, receiptRequired, possibleDuplicate, e.getStatus().isEditable());
    }
}
