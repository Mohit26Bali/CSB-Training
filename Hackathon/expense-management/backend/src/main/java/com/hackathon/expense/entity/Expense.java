package com.hackathon.expense.entity;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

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
@Table(name = "expenses", indexes = {
        @Index(name = "idx_expense_status", columnList = "status"),
        @Index(name = "idx_expense_employee", columnList = "employee_id") })
public class Expense {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id", nullable = false)
    private User employee;

    @Column(nullable = false)
    private LocalDate expenseDate;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ExpenseCategory category;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false, length = 500)
    private String description;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ExpenseStatus status = ExpenseStatus.PENDING;

    @Column(nullable = false)
    private LocalDateTime submittedAt = LocalDateTime.now();

    private String decidedBy;

    private LocalDateTime decidedAt;

    @Column(length = 255)
    private String rejectionReason;

    /** Why it was returned for changes. */
    @Column(length = 255)
    private String managerNote;

    /** The first of two approvals on a large claim. */
    private String firstApprovedBy;

    private String paidBy;
    private LocalDateTime paidAt;

    @Column(length = 60)
    private String paymentReference;

    protected Expense() {
    }

    public Expense(User employee, LocalDate expenseDate, ExpenseCategory category, BigDecimal amount,
                   String description) {
        this.employee = employee;
        this.expenseDate = expenseDate;
        this.category = category;
        this.amount = amount;
        this.description = description;
    }

    /** Records the final decision. The service guarantees this is only called when the claim is waiting for one. */
    public void decide(ExpenseStatus decision, String managerUsername, String reason) {
        decide(decision, managerUsername, reason, LocalDateTime.now());
    }

    public void decide(ExpenseStatus decision, String managerUsername, String reason, LocalDateTime at) {
        this.status = decision;
        this.decidedBy = managerUsername;
        this.decidedAt = at;
        this.rejectionReason = reason;
        this.managerNote = null;
    }

    public void firstApproval(String managerUsername) {
        this.status = ExpenseStatus.AWAITING_SECOND;
        this.firstApprovedBy = managerUsername;
    }

    public void sendBack(String note) {
        this.status = ExpenseStatus.RETURNED;
        this.managerNote = note;
        this.firstApprovedBy = null;
    }

    /** The owner's correction. It is waiting for a decision again, from the start. */
    public void edit(LocalDate expenseDate, ExpenseCategory category, BigDecimal amount, String description, LocalDateTime at) {
        this.expenseDate = expenseDate;
        this.category = category;
        this.amount = amount;
        this.description = description;
        this.status = ExpenseStatus.PENDING;
        this.managerNote = null;
        this.firstApprovedBy = null;
        this.submittedAt = at;
    }

    public void withdraw() {
        this.status = ExpenseStatus.WITHDRAWN;
    }

    public void pay(String managerUsername, String reference, LocalDateTime at) {
        this.status = ExpenseStatus.PAID;
        this.paidBy = managerUsername;
        this.paidAt = at;
        this.paymentReference = reference;
    }

    public String getManagerNote() {
        return managerNote;
    }

    public String getFirstApprovedBy() {
        return firstApprovedBy;
    }

    public String getPaidBy() {
        return paidBy;
    }

    public LocalDateTime getPaidAt() {
        return paidAt;
    }

    public String getPaymentReference() {
        return paymentReference;
    }

    public Long getId() {
        return id;
    }

    public User getEmployee() {
        return employee;
    }

    public LocalDate getExpenseDate() {
        return expenseDate;
    }

    public ExpenseCategory getCategory() {
        return category;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public String getDescription() {
        return description;
    }

    public ExpenseStatus getStatus() {
        return status;
    }

    public LocalDateTime getSubmittedAt() {
        return submittedAt;
    }

    public void setSubmittedAt(LocalDateTime submittedAt) {
        this.submittedAt = submittedAt;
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
}
