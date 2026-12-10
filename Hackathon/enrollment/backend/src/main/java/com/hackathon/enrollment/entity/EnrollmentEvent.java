package com.hackathon.enrollment.entity;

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

/** What happened to an enrollment: the status it moved to, who did it and why. Never changed afterwards. */
@Entity
@Table(name = "enrollment_events")
public class EnrollmentEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "enrollment_id", nullable = false)
    private Enrollment enrollment;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private EnrollmentStatus status;

    @Column(nullable = false, length = 60)
    private String actor;

    @Column(length = 300)
    private String note;

    @Column(name = "happened_at", nullable = false)
    private LocalDateTime happenedAt;

    protected EnrollmentEvent() {
    }

    public EnrollmentEvent(Enrollment enrollment, String actor, String note, LocalDateTime at) {
        this.enrollment = enrollment;
        this.status = enrollment.getStatus();
        this.actor = actor;
        this.note = note;
        this.happenedAt = at;
    }

    public EnrollmentStatus getStatus() {
        return status;
    }

    public String getActor() {
        return actor;
    }

    public String getNote() {
        return note;
    }

    public LocalDateTime getHappenedAt() {
        return happenedAt;
    }
}
