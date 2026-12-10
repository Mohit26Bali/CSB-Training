package com.hackathon.appointment.entity;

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
import jakarta.persistence.Index;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** A customer's booking of one slot. At most one PENDING or CONFIRMED appointment exists per slot at any time. */
@Entity
@Table(name = "appointments", indexes = {
        @Index(name = "idx_appt_slot_status", columnList = "slot_id, status"),
        @Index(name = "idx_appt_customer", columnList = "customer_id")
})
public class Appointment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "slot_id", nullable = false)
    private Slot slot;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private User customer;

    @Column(length = 300)
    private String reason;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private AppointmentStatus status = AppointmentStatus.PENDING;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    private LocalDateTime confirmedAt;

    private String confirmedBy;

    private LocalDateTime cancelledAt;

    private String cancelledBy;

    @Column(length = 300)
    private String cancelReason;

    private LocalDateTime expiresAt;

    /** True when the provider proposed a new time and the customer has not yet agreed. */
    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean awaitingCustomer;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean lateCancel;

    protected Appointment() {
    }

    public Appointment(Slot slot, User customer, String reason) {
        this(slot, customer, reason, LocalDateTime.now());
    }

    /** createdAt is passed in so the service can use the practice's clock and time zone. */
    public Appointment(Slot slot, User customer, String reason, LocalDateTime createdAt) {
        this.createdAt = createdAt;
        this.slot = slot;
        this.customer = customer;
        this.reason = reason;
    }

    public void confirm(String provider, LocalDateTime now) {
        this.status = AppointmentStatus.CONFIRMED;
        this.confirmedAt = now;
        this.confirmedBy = provider;
    }

    public void cancel(String by, String reason, LocalDateTime now) {
        this.status = AppointmentStatus.CANCELLED;
        this.cancelledAt = now;
        this.cancelledBy = by;
        this.cancelReason = reason;
    }

    /** Used by the demo data. */
    public void forceState(AppointmentStatus status, LocalDateTime createdAt, String by, String reason) {
        this.createdAt = createdAt;
        this.status = status;
        if (status == AppointmentStatus.CONFIRMED) {
            this.confirmedAt = createdAt.plusHours(4);
            this.confirmedBy = by;
        } else if (status == AppointmentStatus.CANCELLED) {
            this.cancelledAt = createdAt.plusHours(9);
            this.cancelledBy = by;
            this.cancelReason = reason;
        }
    }

    /** Set at booking: when an unanswered request is released. */
    public void setExpiresAt(LocalDateTime expiresAt) {
        this.expiresAt = expiresAt;
    }

    public void expire() {
        this.status = AppointmentStatus.EXPIRED;
    }

    /** Moves to another slot. It needs agreeing again: by the provider, or by the customer when the provider moved it. */
    public void reschedule(Slot slot, boolean byProvider, LocalDateTime expiresAt) {
        this.slot = slot;
        this.status = AppointmentStatus.PENDING;
        this.awaitingCustomer = byProvider;
        this.expiresAt = expiresAt;
        this.confirmedAt = null;
        this.confirmedBy = null;
    }

    public void markLate() {
        this.lateCancel = true;
    }

    public void recordOutcome(AppointmentStatus outcome) {
        this.status = outcome;
    }

    public LocalDateTime getExpiresAt() {
        return expiresAt;
    }

    public boolean isAwaitingCustomer() {
        return awaitingCustomer;
    }

    public boolean isLateCancel() {
        return lateCancel;
    }

    public Long getId() {
        return id;
    }

    public Slot getSlot() {
        return slot;
    }

    public User getCustomer() {
        return customer;
    }

    public String getReason() {
        return reason;
    }

    public AppointmentStatus getStatus() {
        return status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getConfirmedAt() {
        return confirmedAt;
    }

    public String getConfirmedBy() {
        return confirmedBy;
    }

    public LocalDateTime getCancelledAt() {
        return cancelledAt;
    }

    public String getCancelledBy() {
        return cancelledBy;
    }

    public String getCancelReason() {
        return cancelReason;
    }
}
