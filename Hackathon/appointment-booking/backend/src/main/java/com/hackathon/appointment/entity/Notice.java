package com.hackathon.appointment.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import jakarta.persistence.*;

/** Something that happened which one person should know about, shown inside the app. */
@Entity
@Table(name = "notices", indexes = @Index(name = "idx_notice_user", columnList = "user_id"))
public class Notice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private User user;

    @Column(nullable = false, length = 300)
    private String message;

    private Long appointmentId;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    private LocalDateTime readAt;

    protected Notice() {
    }

    public Notice(User user, String message, Long appointmentId, LocalDateTime createdAt) {
        this.user = user;
        this.message = message;
        this.appointmentId = appointmentId;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getMessage() {
        return message;
    }

    public Long getAppointmentId() {
        return appointmentId;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getReadAt() {
        return readAt;
    }
}
