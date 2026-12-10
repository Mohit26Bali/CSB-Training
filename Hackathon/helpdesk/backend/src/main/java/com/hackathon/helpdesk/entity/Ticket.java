package com.hackathon.helpdesk.entity;

import java.time.LocalDateTime;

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

@Entity
@Table(name = "tickets")
public class Ticket {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 2000)
    private String description;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Category category;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Priority priority;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private TicketStatus status = TicketStatus.OPEN;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "requester_id", nullable = false)
    private User requester;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignee_id")
    private User assignee;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    private LocalDateTime updatedAt;

    /** When the SLA runs out: created time plus the priority's hours. */
    @Column(nullable = false)
    private LocalDateTime dueAt;

    private LocalDateTime resolvedAt;

    private LocalDateTime closedAt;

    @Column(length = 1000)
    private String resolution;

    protected Ticket() {
    }

    public Ticket(String title, String description, Category category, Priority priority, User requester) {
        this.title = title;
        this.description = description;
        this.category = category;
        this.priority = priority;
        this.requester = requester;
        this.dueAt = createdAt.plusHours(priority.getSlaHours());
    }

    /** Used by the demo data to create tickets that started in the past. */
    public void startedAt(LocalDateTime when) {
        this.createdAt = when;
        this.dueAt = when.plusHours(priority.getSlaHours());
    }

    /** When the current SLA clock started; empty means when the ticket was raised. A reopened ticket starts a new one. */
    private LocalDateTime slaStart;

    /** Counted minutes the clock has been paused while waiting for the employee. */
    private Long pausedMinutes;

    private LocalDateTime waitingSince;

    public void assignTo(User agent, LocalDateTime now) {
        this.assignee = agent;
        touch(now);
    }

    public void moveTo(TicketStatus next, String note, LocalDateTime now) {
        this.status = next;
        waitingSince = next == TicketStatus.WAITING_ON_EMPLOYEE ? now : null;
        if (next == TicketStatus.RESOLVED) {
            this.resolvedAt = now;
            this.resolution = note;
        } else if (next == TicketStatus.CLOSED || next == TicketStatus.CANCELLED) {
            this.closedAt = now;
        }
        touch(now);
    }

    /** The waiting time is over: remember it and move the deadline. */
    public void resumeClock(long waitedMinutes, LocalDateTime newDue) {
        this.pausedMinutes = getPausedMinutes() + waitedMinutes;
        this.dueAt = newDue;
        this.waitingSince = null;
    }

    /** Back to work on a fix that did not hold: a new SLA clock, and the old answer no longer applies (the history keeps it). */
    public void reopen(LocalDateTime newDue, LocalDateTime now) {
        this.status = TicketStatus.IN_PROGRESS;
        this.resolvedAt = null;
        this.resolution = null;
        this.slaStart = now;
        this.pausedMinutes = 0L;
        this.waitingSince = null;
        this.dueAt = newDue;
        touch(now);
    }

    /** An agent corrects what the employee chose. */
    public void triage(Category category, Priority priority, LocalDateTime newDue, LocalDateTime now) {
        this.category = category;
        this.priority = priority;
        this.dueAt = newDue;
        touch(now);
    }

    public void touch(LocalDateTime now) {
        this.updatedAt = now;
    }

    public LocalDateTime getSlaStart() {
        return slaStart == null ? createdAt : slaStart;
    }

    public long getPausedMinutes() {
        return pausedMinutes == null ? 0 : pausedMinutes;
    }

    public LocalDateTime getWaitingSince() {
        return waitingSince;
    }

    public void setDueAt(LocalDateTime dueAt) {
        this.dueAt = dueAt;
    }

    public Long getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public String getDescription() {
        return description;
    }

    public Category getCategory() {
        return category;
    }

    public Priority getPriority() {
        return priority;
    }

    public TicketStatus getStatus() {
        return status;
    }

    public User getRequester() {
        return requester;
    }

    public User getAssignee() {
        return assignee;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public LocalDateTime getDueAt() {
        return dueAt;
    }

    public LocalDateTime getResolvedAt() {
        return resolvedAt;
    }

    public void setResolvedAt(LocalDateTime resolvedAt) {
        this.resolvedAt = resolvedAt;
    }

    public LocalDateTime getClosedAt() {
        return closedAt;
    }

    public void setClosedAt(LocalDateTime closedAt) {
        this.closedAt = closedAt;
    }

    public String getResolution() {
        return resolution;
    }

    public void setResolution(String resolution) {
        this.resolution = resolution;
    }

    public void forceStatus(TicketStatus status) {
        this.status = status;
    }
}
