package com.hackathon.warranty.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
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

/** A message or a step in a claim's history: who, when, and what they wrote. Never changed once written. */
@Entity
@Table(name = "claim_events", indexes = @Index(name = "idx_event_claim", columnList = "claim_id"))
public class ClaimEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "claim_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Claim claim;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 30)
    private EventType type;

    @Column(nullable = false, length = 100)
    private String actorName;

    @Column(nullable = false)
    private boolean byAgent;

    @Column(length = 1000)
    private String message;

    @Column(nullable = false)
    private LocalDateTime at;

    protected ClaimEvent() {
    }

    public ClaimEvent(Claim claim, EventType type, String actorName, boolean byAgent, String message, LocalDateTime at) {
        this.claim = claim;
        this.type = type;
        this.actorName = actorName;
        this.byAgent = byAgent;
        this.message = message;
        this.at = at;
    }

    public Long getId() {
        return id;
    }

    public EventType getType() {
        return type;
    }

    public String getActorName() {
        return actorName;
    }

    public boolean isByAgent() {
        return byAgent;
    }

    public String getMessage() {
        return message;
    }

    public LocalDateTime getAt() {
        return at;
    }
}
