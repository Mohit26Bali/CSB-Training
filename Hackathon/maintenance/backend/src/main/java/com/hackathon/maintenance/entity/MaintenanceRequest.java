package com.hackathon.maintenance.entity;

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

@Entity
@Table(name = "maintenance_requests")
public class MaintenanceRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 12)
    private Category category;

    @Column(nullable = false, length = 1000)
    private String description;

    @Column(nullable = false, length = 100)
    private String location;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 10)
    private Priority priority;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 12)
    private RequestStatus status = RequestStatus.OPEN;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "resident_id", nullable = false)
    private User resident;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "technician_id")
    private Technician technician;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    private LocalDateTime assignedAt;

    private LocalDateTime startedAt;

    private LocalDateTime resolvedAt;

    private LocalDateTime closedAt;

    private LocalDateTime updatedAt;

    /** When it should be resolved by, from its priority when it was reported. Never enforced; it only marks a request overdue. */
    private LocalDateTime dueAt;

    /** What was done; mandatory when the request is resolved, and visible to the resident. */
    @Column(length = 1000)
    private String resolutionNotes;

    /** How many residents reported this problem: 1, plus every duplicate the manager linked to it. */
    @Column(nullable = false, columnDefinition = "integer default 1")
    private int reports = 1;

    /** Set when this request was closed as a duplicate of another. */
    private Long duplicateOfId;

    /** How many times a resolved request was sent back to be done again. */
    @Column(nullable = false, columnDefinition = "integer default 0")
    private int reopenCount;

    /** The current technician's trade differs from this request's category, and the manager confirmed it. */
    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean tradeMismatch;

    protected MaintenanceRequest() {
    }

    public MaintenanceRequest(Category category, String description, String location, Priority priority, User resident, LocalDateTime now,
                              LocalDateTime dueAt) {
        this.category = category;
        this.description = description;
        this.location = location;
        this.priority = priority;
        this.resident = resident;
        this.createdAt = now;
        this.updatedAt = now;
        this.dueAt = dueAt;
    }

    /** Assigning moves an open request to ASSIGNED; reassigning an assigned or in-progress one keeps its status. */
    public void assignTo(Technician technician, boolean mismatch, LocalDateTime now) {
        this.technician = technician;
        this.tradeMismatch = mismatch;
        if (status == RequestStatus.OPEN) {
            this.status = RequestStatus.ASSIGNED;
        }
        this.assignedAt = now;
        this.updatedAt = now;
    }

    public void moveTo(RequestStatus next, String notes, LocalDateTime now) {
        RequestStatus before = this.status;
        this.status = next;
        switch (next) {
            case IN_PROGRESS -> {
                this.startedAt = this.startedAt == null ? now : this.startedAt;
                this.resolvedAt = null;
                if (before == RequestStatus.RESOLVED) {
                    this.reopenCount++;
                }
            }
            case RESOLVED -> {
                this.resolvedAt = now;
                this.resolutionNotes = notes;
            }
            case CLOSED -> this.closedAt = now;
            default -> {
            }
        }
        this.updatedAt = now;
    }

    public void cancel(LocalDateTime now) {
        this.status = RequestStatus.CANCELLED;
        this.closedAt = now;
        this.updatedAt = now;
    }

    /** Closes this request as a repeat of another one. */
    public void closeAsDuplicateOf(Long originalId, LocalDateTime now) {
        this.status = RequestStatus.CLOSED;
        this.closedAt = now;
        this.duplicateOfId = originalId;
        this.updatedAt = now;
    }

    public void addReports(int more, LocalDateTime now) {
        this.reports += more;
        this.updatedAt = now;
    }

    public void touch(LocalDateTime now) {
        this.updatedAt = now;
    }

    /** Used by the demo data and the tests. */
    public void forceState(RequestStatus status, Technician technician, LocalDateTime createdAt, LocalDateTime assignedAt,
                           LocalDateTime startedAt, LocalDateTime resolvedAt, LocalDateTime closedAt, String notes) {
        this.status = status;
        this.technician = technician;
        this.createdAt = createdAt;
        this.assignedAt = assignedAt;
        this.startedAt = startedAt;
        this.resolvedAt = resolvedAt;
        this.closedAt = closedAt;
        this.resolutionNotes = notes;
        LocalDateTime last = closedAt != null ? closedAt : resolvedAt != null ? resolvedAt : startedAt != null ? startedAt
                : assignedAt != null ? assignedAt : createdAt;
        this.updatedAt = last;
    }

    /** Used by the demo data and the tests. */
    public void forceDue(LocalDateTime dueAt) {
        this.dueAt = dueAt;
    }

    /** Used by the demo data and the tests. */
    public void forceReopenCount(int count) {
        this.reopenCount = count;
    }

    public Long getId() {
        return id;
    }

    public Category getCategory() {
        return category;
    }

    public String getDescription() {
        return description;
    }

    public String getLocation() {
        return location;
    }

    public Priority getPriority() {
        return priority;
    }

    public RequestStatus getStatus() {
        return status;
    }

    public User getResident() {
        return resident;
    }

    public Technician getTechnician() {
        return technician;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getAssignedAt() {
        return assignedAt;
    }

    public LocalDateTime getStartedAt() {
        return startedAt;
    }

    public LocalDateTime getResolvedAt() {
        return resolvedAt;
    }

    public LocalDateTime getClosedAt() {
        return closedAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public LocalDateTime getDueAt() {
        return dueAt;
    }

    public void setDueAt(LocalDateTime dueAt) {
        this.dueAt = dueAt;
    }

    public String getResolutionNotes() {
        return resolutionNotes;
    }

    public int getReports() {
        return reports;
    }

    public Long getDuplicateOfId() {
        return duplicateOfId;
    }

    public int getReopenCount() {
        return reopenCount;
    }

    public boolean isTradeMismatch() {
        return tradeMismatch;
    }
}
