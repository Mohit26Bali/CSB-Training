package com.hackathon.warranty.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.hackathon.warranty.entity.Claim;

public record ClaimResponse(Long id, Long productId, String productName, String brand, String category,
                            String categoryLabel, String serialNumber, LocalDate warrantyEnd, String customerUsername,
                            String customerName, String issueDescription, String priority, String status,
                            LocalDateTime createdAt, String decidedBy, LocalDateTime decidedAt,
                            String rejectionReason, LocalDateTime repairStartedAt, LocalDateTime completedAt,
                            String resolutionNote, String number, LocalDate purchaseDate, int warrantyMonths, String receiptFile,
                            String outcome, String decidedByName) {

    public static ClaimResponse from(Claim c) {
        return from(c, c.getDecidedBy(), null);
    }

    /** decidedBy is the agent's username (agents only); decidedByName is what everyone may see. */
    public static ClaimResponse from(Claim c, String decidedBy, String decidedByName) {
        return new ClaimResponse(c.getId(), c.getProduct().getId(), c.getProduct().getName(), c.getProduct().getBrand(),
                c.getProduct().getCategory().name(), c.getProduct().getCategory().getLabel(),
                c.getProduct().getSerialNumber(), c.getProduct().getWarrantyEnd(), c.getCustomer().getUsername(),
                c.getCustomer().getFullname(), c.getIssueDescription(), c.getPriority().name(), c.getStatus().name(),
                c.getCreatedAt(), decidedBy, c.getDecidedAt(), c.getRejectionReason(), c.getRepairStartedAt(),
                c.getCompletedAt(), c.getResolutionNote(), "WC-" + (1000 + c.getId()), c.getProduct().getPurchaseDate(), c.getProduct().getWarrantyMonths(),
                c.getProduct().getReceiptFileName(), c.getOutcome() == null ? null : c.getOutcome().name(), decidedByName);
    }
}
