package com.hackathon.enrollment.dto;

import java.time.LocalDate;

/** approvedCount is the seats taken (approved, completed or absent). open means a request would be accepted today. */
public class CourseResponse {

    private final Long id;
    private final String title;
    private final String description;
    private final String category;
    private final String imageUrl;
    private final int capacity;
    private final boolean active;
    private final long approvedCount;
    private final long pendingCount;
    private final long waitlistCount;
    private final LocalDate startDate;
    private final LocalDate enrollmentDeadline;
    private final boolean open;

    public CourseResponse(Long id, String title, String description, String category, String imageUrl, int capacity, boolean active,
                          long approvedCount, long pendingCount, long waitlistCount, LocalDate startDate, LocalDate enrollmentDeadline, boolean open) {
        this.id = id;
        this.title = title;
        this.description = description;
        this.category = category;
        this.imageUrl = imageUrl;
        this.capacity = capacity;
        this.active = active;
        this.approvedCount = approvedCount;
        this.pendingCount = pendingCount;
        this.waitlistCount = waitlistCount;
        this.startDate = startDate;
        this.enrollmentDeadline = enrollmentDeadline;
        this.open = open;
    }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public String getCategory() { return category; }
    public String getImageUrl() { return imageUrl; }
    public int getCapacity() { return capacity; }
    public boolean isActive() { return active; }
    public long getApprovedCount() { return approvedCount; }
    public long getPendingCount() { return pendingCount; }
    public long getWaitlistCount() { return waitlistCount; }
    public LocalDate getStartDate() { return startDate; }
    public LocalDate getEnrollmentDeadline() { return enrollmentDeadline; }
    public boolean isOpen() { return open; }
}
