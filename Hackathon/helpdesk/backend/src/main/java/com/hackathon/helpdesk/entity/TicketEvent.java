package com.hackathon.helpdesk.entity;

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

/** One line of a ticket's history: what happened, by whom, what they said and when. */
@Entity
@Table(name = "ticket_events")
public class TicketEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ticket_id", nullable = false)
    private Ticket ticket;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "actor_id", nullable = false)
    private User actor;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private EventType type;

    @Column(length = 1000)
    private String note;

    @Column(name = "happened_at", nullable = false)
    private LocalDateTime happenedAt;

    protected TicketEvent() {
    }

    public TicketEvent(Ticket ticket, User actor, EventType type, String note, LocalDateTime at) {
        this.ticket = ticket;
        this.actor = actor;
        this.type = type;
        this.note = note;
        this.happenedAt = at;
    }

    public Long getId() {
        return id;
    }

    public User getActor() {
        return actor;
    }

    public EventType getType() {
        return type;
    }

    public String getNote() {
        return note;
    }

    public LocalDateTime getHappenedAt() {
        return happenedAt;
    }
}
