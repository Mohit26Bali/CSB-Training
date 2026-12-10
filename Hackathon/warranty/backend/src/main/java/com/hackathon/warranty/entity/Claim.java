package com.hackathon.warranty.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "claims", indexes = {
        @Index(name = "idx_claim_product", columnList = "product_id"),
        @Index(name = "idx_claim_status", columnList = "status") })
public class Claim {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private User customer;

    @Column(nullable = false, length = 1000)
    private String issueDescription;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 6)
    private ClaimPriority priority = ClaimPriority.MEDIUM;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private ClaimStatus status = ClaimStatus.PENDING;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    private String decidedBy;

    private LocalDateTime decidedAt;

    @Column(length = 255)
    private String rejectionReason;

    private LocalDateTime repairStartedAt;

    private LocalDateTime completedAt;

    @Column(length = 500)
    private String resolutionNote;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(length = 20)
    private RepairOutcome outcome;

    protected Claim() {
    }

    public Claim(Product product, User customer, String issueDescription, ClaimPriority priority) {
        this.product = product;
        this.customer = customer;
        this.issueDescription = issueDescription;
        this.priority = priority;
    }

    public void approve(String agent, LocalDateTime now) {
        this.status = ClaimStatus.APPROVED;
        this.decidedBy = agent;
        this.decidedAt = now;
    }

    public void reject(String agent, String reason, LocalDateTime now) {
        this.status = ClaimStatus.REJECTED;
        this.decidedBy = agent;
        this.decidedAt = now;
        this.rejectionReason = reason;
    }

    public void startRepair(LocalDateTime now) {
        this.status = ClaimStatus.IN_REPAIR;
        this.repairStartedAt = now;
    }

    public void complete(RepairOutcome outcome, String note, LocalDateTime now) {
        this.status = ClaimStatus.COMPLETED;
        this.completedAt = now;
        this.outcome = outcome;
        this.resolutionNote = note;
    }

    public void moveTo(ClaimStatus status) {
        this.status = status;
    }

    public void changePriority(ClaimPriority priority) {
        this.priority = priority;
    }

    public RepairOutcome getOutcome() {
        return outcome;
    }

    public Long getId() {
        return id;
    }

    public Product getProduct() {
        return product;
    }

    public User getCustomer() {
        return customer;
    }

    public String getIssueDescription() {
        return issueDescription;
    }

    public ClaimPriority getPriority() {
        return priority;
    }

    public ClaimStatus getStatus() {
        return status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public String getDecidedBy() {
        return decidedBy;
    }

    public LocalDateTime getDecidedAt() {
        return decidedAt;
    }

    public void setDecidedAt(LocalDateTime decidedAt) {
        this.decidedAt = decidedAt;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }

    public LocalDateTime getRepairStartedAt() {
        return repairStartedAt;
    }

    public void setRepairStartedAt(LocalDateTime repairStartedAt) {
        this.repairStartedAt = repairStartedAt;
    }

    public LocalDateTime getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(LocalDateTime completedAt) {
        this.completedAt = completedAt;
    }

    public String getResolutionNote() {
        return resolutionNote;
    }
}
