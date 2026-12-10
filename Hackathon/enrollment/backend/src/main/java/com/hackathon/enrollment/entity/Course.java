package com.hackathon.enrollment.entity;

import java.time.LocalDate;
import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "courses")
public class Course {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    private String description;

    private String category;

    @Column(length = 500)
    private String imageUrl;

    @Column(nullable = false)
    private int capacity;

    @Column(nullable = false)
    private boolean active = true;

    /** Optional. No requests once it has started. */
    private LocalDate startDate;

    /** Optional. The last day a request is accepted. */
    private LocalDate enrollmentDeadline;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public Course() {
    }

    public Course(String title, String description, String category, int capacity) {
        this.title = title;
        this.description = description;
        this.category = category;
        this.capacity = capacity;
    }

    public boolean hasStarted(LocalDate today) {
        return startDate != null && !startDate.isAfter(today);
    }

    /** Taking new requests: active, not started and not past the deadline. A full course still takes them, for its waiting list. */
    public boolean isOpen(LocalDate today) {
        return active && !hasStarted(today) && (enrollmentDeadline == null || !enrollmentDeadline.isBefore(today));
    }

    public Long getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }

    public int getCapacity() {
        return capacity;
    }

    public void setCapacity(int capacity) {
        this.capacity = capacity;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public LocalDate getEnrollmentDeadline() {
        return enrollmentDeadline;
    }

    public void setEnrollmentDeadline(LocalDate enrollmentDeadline) {
        this.enrollmentDeadline = enrollmentDeadline;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
