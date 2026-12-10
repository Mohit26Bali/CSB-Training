package com.hackathon.enrollment.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/** One person and one course. Asking again after a rejection or cancellation reuses the row; the events keep what happened before. */
@Entity
@Table(name = "enrollments",
       uniqueConstraints = @UniqueConstraint(columnNames = { "user_id", "course_id" }))
public class Enrollment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne
    @JoinColumn(name = "course_id", nullable = false)
    private Course course;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private EnrollmentStatus status = EnrollmentStatus.PENDING;

    /** When it was last asked for: also the place in the waiting list. */
    @Column(nullable = false)
    private LocalDateTime requestedAt = LocalDateTime.now();

    private String decidedBy;
    private LocalDateTime decidedAt;

    /** Why it was rejected or cancelled; shown to the employee. */
    @Column(length = 300)
    private String reason;

    public Enrollment() {
    }

    public Enrollment(User user, Course course) {
        this.user = user;
        this.course = course;
    }

    /** Records a decision together with who made it, when and why. */
    public void decide(EnrollmentStatus decision, String who, String why, LocalDateTime now) {
        this.status = decision;
        this.decidedBy = who;
        this.decidedAt = now;
        this.reason = why;
    }

    /** Asked for (again): a fresh place in the queue and no old decision. */
    public void ask(EnrollmentStatus as, LocalDateTime now) {
        this.status = as;
        this.requestedAt = now;
        this.decidedBy = null;
        this.decidedAt = null;
        this.reason = null;
    }

    /** A freed seat: from the waiting list to waiting for a decision, keeping its place in time. */
    public void promote() {
        this.status = EnrollmentStatus.PENDING;
    }

    public Long getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public Course getCourse() {
        return course;
    }

    public EnrollmentStatus getStatus() {
        return status;
    }

    public LocalDateTime getRequestedAt() {
        return requestedAt;
    }

    public void setRequestedAt(LocalDateTime requestedAt) {
        this.requestedAt = requestedAt;
    }

    public String getDecidedBy() {
        return decidedBy;
    }

    public LocalDateTime getDecidedAt() {
        return decidedAt;
    }

    public String getReason() {
        return reason;
    }
}
