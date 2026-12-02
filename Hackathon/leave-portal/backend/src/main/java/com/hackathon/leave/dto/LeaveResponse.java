package com.hackathon.leave.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.hackathon.leave.entity.LeaveRequest;

/** decidedByName, cancelledBy, cancelledAt and review were added later; the older fields are unchanged. */
public record LeaveResponse(Long id, String employeeUsername, String employeeName, String leaveType,
                            String leaveTypeLabel, LocalDate startDate, LocalDate endDate, int days, String reason,
                            String status, LocalDateTime submittedAt, String decidedBy, LocalDateTime decidedAt,
                            String decisionNote, String decidedByName, String cancelledBy, LocalDateTime cancelledAt,
                            ReviewContext review) {

    public static LeaveResponse from(LeaveRequest r, String decidedByName, ReviewContext review) {
        return new LeaveResponse(r.getId(), r.getEmployee().getUsername(), r.getEmployee().getFullname(),
                r.getLeaveType().name(), r.getLeaveType().getLabel(), r.getStartDate(), r.getEndDate(), r.getDays(),
                r.getReason(), r.getStatus().name(), r.getSubmittedAt(), r.getDecidedBy(), r.getDecidedAt(),
                r.getDecisionNote(), decidedByName, r.getCancelledBy(), r.getCancelledAt(), review);
    }
}
