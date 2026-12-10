package com.hackathon.complaints.entity;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "complaints")
public class Complaint {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String subject;

    @Column(nullable = false, length = 2000)
    private String description;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Category category;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Priority priority;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ComplaintStatus status = ComplaintStatus.OPEN;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private User customer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignee_id")
    private User assignee;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    private LocalDateTime updatedAt;

    private LocalDateTime resolvedAt;

    private LocalDateTime closedAt;

    /** What the agent did about it; mandatory when the complaint is resolved, and visible to the customer. */
    @Column(length = 1000)
    private String resolution;

    /** The customer's 1 to 5 rating of how it was handled, given once after it is resolved. */
    private Integer rating;

    @Column(length = 500)
    private String feedback;

    /** When the desk must answer first, and when it must resolve. Empty on rows from before targets existed, until start-up fills them. */
    private LocalDateTime responseDueAt;

    private LocalDateTime resolutionDueAt;

    /** When an agent first answered or started on it. */
    private LocalDateTime firstRespondedAt;

    /** Set while waiting for the customer, so the wait can be added to the resolution target afterwards. */
    private LocalDateTime waitingSince;

    protected Complaint() {
    }

    public Complaint(String subject, String description, Category category, Priority priority, User customer) {
        this(subject, description, category, priority, customer, LocalDateTime.now());
    }

    public Complaint(String subject, String description, Category category, Priority priority, User customer, LocalDateTime at) {
        this.subject = subject;
        this.description = description;
        this.category = category;
        this.priority = priority;
        this.customer = customer;
        this.createdAt = at;
    }

    public void setTargets(LocalDateTime responseDue, LocalDateTime resolutionDue) {
        this.responseDueAt = responseDue;
        this.resolutionDueAt = resolutionDue;
    }

    public void assignTo(User agent, LocalDateTime now) {
        this.assignee = agent;
        touch(now);
    }

    /** Only the first time counts. */
    public void responded(LocalDateTime now) {
        if (firstRespondedAt == null) {
            firstRespondedAt = now;
        }
    }

    public void moveTo(ComplaintStatus next, String note, LocalDateTime now) {
        if (status == ComplaintStatus.WAITING_ON_CUSTOMER && waitingSince != null && resolutionDueAt != null) {
            // the time spent waiting for the customer does not count against the desk
            resolutionDueAt = resolutionDueAt.plus(java.time.Duration.between(waitingSince, now));
        }
        waitingSince = next == ComplaintStatus.WAITING_ON_CUSTOMER ? now : null;
        this.status = next;
        if (next == ComplaintStatus.RESOLVED) {
            this.resolvedAt = now;
            this.resolution = note;
        } else if (next == ComplaintStatus.CLOSED) {
            this.closedAt = now;
        } else if (next == ComplaintStatus.WITHDRAWN) {
            this.closedAt = now;
        }
        touch(now);
    }

    /** Back to work: the old answer and rating no longer apply (they stay in the timeline) and the resolution clock starts again. */
    public void reopen(LocalDateTime newResolutionDue, LocalDateTime now) {
        this.status = ComplaintStatus.IN_PROGRESS;
        this.resolvedAt = null;
        this.resolution = null;
        this.rating = null;
        this.feedback = null;
        this.resolutionDueAt = newResolutionDue;
        touch(now);
    }

    /** An agent corrects what the customer chose. */
    public void triage(Category category, Priority priority, LocalDateTime now) {
        this.category = category;
        this.priority = priority;
        touch(now);
    }

    public void rate(int rating, String feedback, LocalDateTime now) {
        this.rating = rating;
        this.feedback = feedback;
        touch(now);
    }

    public void touch(LocalDateTime now) {
        this.updatedAt = now;
    }

    /** Used by the demo data and tests: puts the complaint in a past state. */
    public void forceState(ComplaintStatus status, LocalDateTime createdAt, LocalDateTime resolvedAt, LocalDateTime closedAt, String resolution) {
        this.status = status;
        this.createdAt = createdAt;
        this.resolvedAt = resolvedAt;
        this.closedAt = closedAt;
        this.resolution = resolution;
        this.updatedAt = closedAt != null ? closedAt : resolvedAt != null ? resolvedAt : createdAt.plusHours(2);
        this.waitingSince = status == ComplaintStatus.WAITING_ON_CUSTOMER ? createdAt.plusHours(2) : null;
        this.responseDueAt = null;
        this.resolutionDueAt = null;
        this.firstRespondedAt = status == ComplaintStatus.OPEN ? null : createdAt.plusMinutes(35);
    }

    public LocalDateTime getResponseDueAt() {
        return responseDueAt;
    }

    public LocalDateTime getResolutionDueAt() {
        return resolutionDueAt;
    }

    public LocalDateTime getFirstRespondedAt() {
        return firstRespondedAt;
    }

    public Long getId() {
        return id;
    }

    public String getSubject() {
        return subject;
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

    public ComplaintStatus getStatus() {
        return status;
    }

    public User getCustomer() {
        return customer;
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

    public LocalDateTime getResolvedAt() {
        return resolvedAt;
    }

    public LocalDateTime getClosedAt() {
        return closedAt;
    }

    public String getResolution() {
        return resolution;
    }

    public Integer getRating() {
        return rating;
    }

    public String getFeedback() {
        return feedback;
    }
}
