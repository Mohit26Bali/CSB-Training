package com.hackathon.library.entity;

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

/** One member's hold on one copy of a book: reserved, then issued, then returned (or the reservation is cancelled). */
@Entity
@Table(name = "loans", indexes = {
        @Index(name = "idx_loan_book_status", columnList = "book_id, status"),
        @Index(name = "idx_loan_member_status", columnList = "member_id, status"),
        @Index(name = "idx_loan_status_due", columnList = "status, dueDate") })
public class Loan {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "book_id", nullable = false)
    private Book book;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id", nullable = false)
    private User member;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private LoanStatus status = LoanStatus.RESERVED;

    @Column(nullable = false)
    private LocalDateTime reservedAt = LocalDateTime.now();

    private LocalDateTime issuedAt;

    private LocalDate dueDate;

    private LocalDateTime returnedAt;

    private String issuedBy;

    private String returnedBy;

    /** Fine charged when the book came back late, in rupees. */
    private Integer fine;

    private String cancelledBy;

    private LocalDateTime cancelledAt;

    @Column(length = 300)
    private String cancelReason;

    protected Loan() {
    }

    public Loan(Book book, User member) {
        this.book = book;
        this.member = member;
    }

    public Loan(Book book, User member, LocalDateTime reservedAt) {
        this(book, member);
        this.reservedAt = reservedAt;
    }

    public void issue(String librarian, LocalDate dueDate) {
        issue(librarian, dueDate, LocalDateTime.now());
    }

    public void issue(String librarian, LocalDate dueDate, LocalDateTime now) {
        this.status = LoanStatus.ISSUED;
        this.issuedAt = now;
        this.issuedBy = librarian;
        this.dueDate = dueDate;
    }

    public void giveBack(String librarian, int fine) {
        giveBack(librarian, fine, LocalDateTime.now());
    }

    public void giveBack(String librarian, int fine, LocalDateTime now) {
        this.status = LoanStatus.RETURNED;
        this.returnedAt = now;
        this.returnedBy = librarian;
        this.fine = fine;
    }

    public void cancel() {
        this.status = LoanStatus.CANCELLED;
    }

    /** Records who withdrew the reservation (the member, or the desk with a reason the member sees) and when. */
    public void cancel(String by, String reason, LocalDateTime now) {
        this.status = LoanStatus.CANCELLED;
        this.cancelledBy = by;
        this.cancelReason = reason;
        this.cancelledAt = now;
    }

    public String getCancelledBy() {
        return cancelledBy;
    }

    public LocalDateTime getCancelledAt() {
        return cancelledAt;
    }

    public String getCancelReason() {
        return cancelReason;
    }

    public boolean isHolding() {
        return LoanStatus.HOLDING.contains(status);
    }

    public Long getId() {
        return id;
    }

    public Book getBook() {
        return book;
    }

    public User getMember() {
        return member;
    }

    public LoanStatus getStatus() {
        return status;
    }

    public LocalDateTime getReservedAt() {
        return reservedAt;
    }

    public void setReservedAt(LocalDateTime reservedAt) {
        this.reservedAt = reservedAt;
    }

    public LocalDateTime getIssuedAt() {
        return issuedAt;
    }

    public void setIssuedAt(LocalDateTime issuedAt) {
        this.issuedAt = issuedAt;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public LocalDateTime getReturnedAt() {
        return returnedAt;
    }

    public void setReturnedAt(LocalDateTime returnedAt) {
        this.returnedAt = returnedAt;
    }

    public String getIssuedBy() {
        return issuedBy;
    }

    public String getReturnedBy() {
        return returnedBy;
    }

    public Integer getFine() {
        return fine;
    }

    public void setFine(Integer fine) {
        this.fine = fine;
    }
}
