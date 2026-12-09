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
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * One line in a request's history: who did what, when, and what changed. Names are copied in, so the history stays true if a
 * technician is renamed later. An internal event (a manager's private note) is never shown to the resident.
 */
@Entity
@Table(name = "request_events", indexes = @Index(name = "idx_request_events_request", columnList = "request_id, happened_at"))
public class RequestEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "request_id", nullable = false)
    private MaintenanceRequest request;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private EventType type;

    @Column(nullable = false, length = 100)
    private String actorName;

    /** RESIDENT, FACILITY_MANAGER, or SYSTEM for history rebuilt from the old timestamps. */
    @Column(nullable = false, length = 20)
    private String actorRole;

    @Column(name = "happened_at", nullable = false)
    private LocalDateTime at;

    @Column(length = 12)
    private String fromStatus;

    @Column(length = 12)
    private String toStatus;

    @Column(length = 80)
    private String fromTechnician;

    @Column(length = 80)
    private String toTechnician;

    @Column(length = 1000)
    private String note;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean internal;

    protected RequestEvent() {
    }

    public RequestEvent(MaintenanceRequest request, EventType type, String actorName, String actorRole, LocalDateTime at) {
        this.request = request;
        this.type = type;
        this.actorName = actorName;
        this.actorRole = actorRole;
        this.at = at;
    }

    public RequestEvent status(RequestStatus from, RequestStatus to) {
        this.fromStatus = from == null ? null : from.name();
        this.toStatus = to == null ? null : to.name();
        return this;
    }

    public RequestEvent technicians(String from, String to) {
        this.fromTechnician = from;
        this.toTechnician = to;
        return this;
    }

    public RequestEvent note(String note, boolean internal) {
        this.note = note == null || note.isBlank() ? null : note.trim();
        this.internal = internal;
        return this;
    }

    public Long getId() {
        return id;
    }

    public MaintenanceRequest getRequest() {
        return request;
    }

    public EventType getType() {
        return type;
    }

    public String getActorName() {
        return actorName;
    }

    public String getActorRole() {
        return actorRole;
    }

    public LocalDateTime getAt() {
        return at;
    }

    public String getFromStatus() {
        return fromStatus;
    }

    public String getToStatus() {
        return toStatus;
    }

    public String getFromTechnician() {
        return fromTechnician;
    }

    public String getToTechnician() {
        return toTechnician;
    }

    public String getNote() {
        return note;
    }

    public boolean isInternal() {
        return internal;
    }
}
