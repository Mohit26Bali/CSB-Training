package com.hackathon.enrollment.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.hackathon.enrollment.entity.EnrollmentStatus;

/** waitlistPosition is set only while waitlisted. canCancel: the employee may still withdraw it. */
public class EnrollmentResponse {

    private final Long id;
    private final Long courseId;
    private final String courseTitle;
    private final String employeeUsername;
    private final String employeeName;
    private final EnrollmentStatus status;
    private final LocalDateTime requestedAt;
    private final String decidedBy;
    private final LocalDateTime decidedAt;
    private final String reason;
    private final Long waitlistPosition;
    private final LocalDate courseStartDate;
    private final boolean canCancel;

    public EnrollmentResponse(Long id, Long courseId, String courseTitle, String employeeUsername, String employeeName, EnrollmentStatus status,
                              LocalDateTime requestedAt, String decidedBy, LocalDateTime decidedAt, String reason, Long waitlistPosition,
                              LocalDate courseStartDate, boolean canCancel) {
        this.id = id;
        this.courseId = courseId;
        this.courseTitle = courseTitle;
        this.employeeUsername = employeeUsername;
        this.employeeName = employeeName;
        this.status = status;
        this.requestedAt = requestedAt;
        this.decidedBy = decidedBy;
        this.decidedAt = decidedAt;
        this.reason = reason;
        this.waitlistPosition = waitlistPosition;
        this.courseStartDate = courseStartDate;
        this.canCancel = canCancel;
    }

    public Long getId() { return id; }
    public Long getCourseId() { return courseId; }
    public String getCourseTitle() { return courseTitle; }
    public String getEmployeeUsername() { return employeeUsername; }
    public String getEmployeeName() { return employeeName; }
    public EnrollmentStatus getStatus() { return status; }
    public LocalDateTime getRequestedAt() { return requestedAt; }
    public String getDecidedBy() { return decidedBy; }
    public LocalDateTime getDecidedAt() { return decidedAt; }
    public String getReason() { return reason; }
    public Long getWaitlistPosition() { return waitlistPosition; }
    public LocalDate getCourseStartDate() { return courseStartDate; }
    public boolean isCanCancel() { return canCancel; }
}
