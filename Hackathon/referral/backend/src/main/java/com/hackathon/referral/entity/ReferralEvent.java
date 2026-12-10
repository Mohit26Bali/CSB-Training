package com.hackathon.referral.entity;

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

/** One step of a referral's history: the stage it reached, who did it, when, and what they wrote. Never changed once written. */
@Entity
@Table(name = "referral_events", indexes = @Index(name = "idx_event_referral", columnList = "referral_id"))
public class ReferralEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "referral_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Referral referral;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 30)
    private ReferralStatus status;

    @Column(nullable = false, length = 100)
    private String actorName;

    /** Shown to the referrer. */
    @Column(length = 255)
    private String message;

    /** Only recruiters ever receive this. */
    @Column(length = 500)
    private String privateNote;

    @Column(nullable = false)
    private LocalDateTime at;

    protected ReferralEvent() {
    }

    public ReferralEvent(Referral referral, ReferralStatus status, String actorName, String message, String privateNote, LocalDateTime at) {
        this.referral = referral;
        this.status = status;
        this.actorName = actorName;
        this.message = message;
        this.privateNote = privateNote;
        this.at = at;
    }

    public Long getId() {
        return id;
    }

    public ReferralStatus getStatus() {
        return status;
    }

    public String getActorName() {
        return actorName;
    }

    public String getMessage() {
        return message;
    }

    public String getPrivateNote() {
        return privateNote;
    }

    public LocalDateTime getAt() {
        return at;
    }
}
