package com.hackathon.expense.entity;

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
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** One line of a claim's history: the status it was in afterwards, who did it, what they said and when. */
@Entity
@Table(name = "expense_events")
public class ExpenseEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "expense_id", nullable = false)
    private Expense expense;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ExpenseStatus status;

    @Column(nullable = false, length = 60)
    private String actor;

    @Column(length = 300)
    private String note;

    @Column(name = "happened_at", nullable = false)
    private LocalDateTime happenedAt;

    protected ExpenseEvent() {
    }

    public ExpenseEvent(Expense expense, String actor, String note, LocalDateTime at) {
        this.expense = expense;
        this.status = expense.getStatus();
        this.actor = actor;
        this.note = note;
        this.happenedAt = at;
    }

    public ExpenseStatus getStatus() {
        return status;
    }

    public String getActor() {
        return actor;
    }

    public String getNote() {
        return note;
    }

    public LocalDateTime getHappenedAt() {
        return happenedAt;
    }
}
