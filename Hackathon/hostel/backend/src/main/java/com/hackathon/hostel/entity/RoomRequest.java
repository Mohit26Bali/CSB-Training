package com.hackathon.hostel.entity;

import java.time.LocalDateTime;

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

/** A student's request for a room. Pending requests, oldest first, are the waiting list. */
@Entity
@Table(name = "room_requests")
public class RoomRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private User student;

    @Enumerated(EnumType.STRING)
    @Column(length = 12)
    private RoomType preferredType;

    @Column(length = 300)
    private String note;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private RequestStatus status = RequestStatus.PENDING;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    private String decidedBy;

    private LocalDateTime decidedAt;

    @Column(length = 300)
    private String decisionReason;

    /** How many earlier pending requests were passed over when this one was approved. Null on rows from before this was recorded. */
    private Integer skippedAhead;

    /** The room given on approval. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id")
    private Room room;

    protected RoomRequest() {
    }

    public RoomRequest(User student, RoomType preferredType, String note) {
        this(student, preferredType, note, LocalDateTime.now());
    }

    public RoomRequest(User student, RoomType preferredType, String note, LocalDateTime now) {
        this.student = student;
        this.preferredType = preferredType;
        this.note = note;
        this.createdAt = now;
    }

    public void approve(String admin, Room room) {
        approve(admin, room, 0, LocalDateTime.now());
    }

    public void approve(String admin, Room room, int skippedAhead, LocalDateTime now) {
        decide(RequestStatus.APPROVED, admin, null, now);
        this.room = room;
        this.skippedAhead = skippedAhead;
    }

    public void reject(String admin, String reason) {
        reject(admin, reason, LocalDateTime.now());
    }

    public void reject(String admin, String reason, LocalDateTime now) {
        decide(RequestStatus.REJECTED, admin, reason, now);
    }

    public void cancel() {
        cancel(null, null, LocalDateTime.now());
    }

    /** by is the student who cancelled; it is kept in decidedBy so the history says who ended the request. */
    public void cancel(String by, String reason, LocalDateTime now) {
        decide(RequestStatus.CANCELLED, by, reason, now);
    }

    private void decide(RequestStatus status, String by, String reason, LocalDateTime now) {
        this.status = status;
        this.decidedBy = by;
        this.decidedAt = now;
        this.decisionReason = reason;
    }

    public int getSkippedAhead() {
        return skippedAhead == null ? 0 : skippedAhead;
    }

    public Long getId() {
        return id;
    }

    public User getStudent() {
        return student;
    }

    public RoomType getPreferredType() {
        return preferredType;
    }

    public String getNote() {
        return note;
    }

    public RequestStatus getStatus() {
        return status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public String getDecidedBy() {
        return decidedBy;
    }

    public LocalDateTime getDecidedAt() {
        return decidedAt;
    }

    public void setDecidedAt(LocalDateTime decidedAt) {
        this.decidedAt = decidedAt;
    }

    public String getDecisionReason() {
        return decisionReason;
    }

    public Room getRoom() {
        return room;
    }
}
