package com.hackathon.visitors.entity;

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

/** One line of a visit's history: what happened, who did it and when. Never changed once written. */
@Entity
@Table(name = "visit_events", indexes = @Index(name = "idx_event_visit", columnList = "visit_id"))
public class VisitEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "visit_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Visit visit;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 30)
    private EventType type;

    @Column(nullable = false, length = 100)
    private String actorName;

    @Column(length = 500)
    private String note;

    @Column(nullable = false)
    private LocalDateTime at;

    protected VisitEvent() {
    }

    public VisitEvent(Visit visit, EventType type, String actorName, String note, LocalDateTime at) {
        this.visit = visit;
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
