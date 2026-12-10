package com.hackathon.procurement.entity;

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

/** One line of a request's history: who did what, when, and the note they gave. Never changed once written. */
@Entity
@Table(name = "request_events", indexes = @Index(name = "idx_event_request", columnList = "request_id"))
public class RequestEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "request_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private PurchaseRequest request;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 30)
    private EventType type;

    /** The name as it was then, so the history still reads right if an account changes. */
    @Column(nullable = false, length = 100)
    private String actorName;

    @Column(length = 500)
    private String note;

    @Column(nullable = false)
    private LocalDateTime at;

    protected RequestEvent() {
    }

    public RequestEvent(PurchaseRequest request, EventType type, String actorName, String note, LocalDateTime at) {
        this.request = request;
        this.type = type;
        this.actorName = actorName;
        this.note = note;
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

    public String getNote() {
        return note;
    }

    public LocalDateTime getAt() {
        return at;
    }
}
