package com.hackathon.hostel.entity;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** A student living in a room. vacatedAt is null while the allocation is active. */
@Entity
@Table(name = "room_allocations")
public class RoomAllocation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "room_id", nullable = false)
    private Room room;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private User student;

    @Column(nullable = false)
    private LocalDateTime allocatedAt = LocalDateTime.now();

    @Column(nullable = false, length = 50)
    private String allocatedBy;

    private LocalDateTime vacatedAt;

    /** Who ended the stay and why. Null while active, and on rows from before this was recorded. */
    @Column(length = 50)
    private String vacatedBy;

    @Column(length = 300)
    private String vacateReason;

    /** The number of the room the student was moved from, when this allocation began with a move. */
    @Column(length = 20)
    private String movedFrom;

    protected RoomAllocation() {
    }

    public RoomAllocation(Room room, User student, String allocatedBy) {
        this(room, student, allocatedBy, LocalDateTime.now());
    }

    public RoomAllocation(Room room, User student, String allocatedBy, LocalDateTime now) {
        this.room = room;
        this.student = student;
        this.allocatedBy = allocatedBy;
        this.allocatedAt = now;
    }

    public boolean isActive() {
        return vacatedAt == null;
    }

    public void vacate() {
        vacate(null, null, LocalDateTime.now());
    }

    public void vacate(String by, String reason, LocalDateTime now) {
        this.vacatedAt = now;
        this.vacatedBy = by;
        this.vacateReason = reason;
    }

    public void movedFrom(String roomNumber) {
        this.movedFrom = roomNumber;
    }

    public String getVacatedBy() {
        return vacatedBy;
    }

    public String getVacateReason() {
        return vacateReason;
    }

    public String getMovedFrom() {
        return movedFrom;
    }

    public Long getId() {
        return id;
    }

    public Room getRoom() {
        return room;
    }

    public User getStudent() {
        return student;
    }

    public LocalDateTime getAllocatedAt() {
        return allocatedAt;
    }

    public void setAllocatedAt(LocalDateTime allocatedAt) {
        this.allocatedAt = allocatedAt;
    }

    public String getAllocatedBy() {
        return allocatedBy;
    }

    public LocalDateTime getVacatedAt() {
        return vacatedAt;
    }

    public void setVacatedAt(LocalDateTime vacatedAt) {
        this.vacatedAt = vacatedAt;
    }
}
