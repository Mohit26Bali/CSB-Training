package com.hackathon.appointment.entity;

import java.time.LocalDate;

import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import jakarta.persistence.*;

/** A day on which a provider takes no appointments. */
@Entity
@Table(name = "blocked_days", uniqueConstraints = @UniqueConstraint(columnNames = { "provider_id", "blocked_date" }))
public class BlockedDay {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "provider_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Provider provider;

    @Column(name = "blocked_date", nullable = false)
    private LocalDate date;

    @Column(nullable = false, length = 300)
    private String reason;

    protected BlockedDay() {
    }

    public BlockedDay(Provider provider, LocalDate date, String reason) {
        this.provider = provider;
        this.date = date;
        this.reason = reason;
    }

    public Long getId() {
        return id;
    }

    public Provider getProvider() {
        return provider;
    }

    public LocalDate getDate() {
        return date;
    }

    public String getReason() {
        return reason;
    }
}
