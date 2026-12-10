package com.hackathon.complaints.dto;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import com.hackathon.complaints.entity.Complaint;
import com.hackathon.complaints.entity.ComplaintStatus;

/**
 * number is the readable reference (CMP-2042). ageDays is how long an active complaint has been waiting. overdue means a target has passed
 * while the desk still has to act (never while waiting for the customer). customerActions is what its owner may do now.
 */
public record ComplaintResponse(Long id, String number, String subject, String description, String category, String priority,
                                String status, String customerUsername, String customerName, String assigneeUsername,
                                String assigneeName, LocalDateTime createdAt, LocalDateTime updatedAt,
                                LocalDateTime resolvedAt, LocalDateTime closedAt, String resolution, Integer rating,
                                String feedback, long ageDays, List<String> allowedNext, boolean canRate,
                                LocalDateTime responseDueAt, LocalDateTime resolutionDueAt, LocalDateTime firstRespondedAt,
                                boolean overdue, LocalDateTime reopenUntil, List<String> customerActions) {

    public static String numberOf(Long id) {
        return "CMP-" + (2000 + id);
    }

    public static ComplaintResponse from(Complaint c, LocalDateTime now, int reopenDays) {
        ComplaintStatus status = c.getStatus();
        long age = status.isActive() ? Duration.between(c.getCreatedAt(), now).toDays() : 0;
        boolean canRate = status.isFinished() && c.getRating() == null;
        boolean deskToAct = status == ComplaintStatus.OPEN || status == ComplaintStatus.IN_PROGRESS;
        boolean overdue = deskToAct && ((c.getFirstRespondedAt() == null && c.getResponseDueAt() != null && c.getResponseDueAt().isBefore(now))
                || (c.getResolutionDueAt() != null && c.getResolutionDueAt().isBefore(now)));
        LocalDateTime reopenUntil = status == ComplaintStatus.RESOLVED && c.getResolvedAt() != null ? c.getResolvedAt().plusDays(reopenDays) : null;
        List<String> actions = new ArrayList<>();
        if (status.isActive()) {
            actions.add("REPLY");
        }
        if (status == ComplaintStatus.OPEN) {
            actions.add("WITHDRAW");
        }
        if (status == ComplaintStatus.RESOLVED) {
            actions.add("CONFIRM");
            if (reopenUntil != null && now.isBefore(reopenUntil)) {
                actions.add("REOPEN");
            }
        }
        if (canRate) {
            actions.add("RATE");
        }
        return new ComplaintResponse(c.getId(), numberOf(c.getId()), c.getSubject(), c.getDescription(), c.getCategory().name(),
                c.getPriority().name(), status.name(), c.getCustomer().getUsername(), c.getCustomer().getFullname(),
                c.getAssignee() == null ? null : c.getAssignee().getUsername(),
                c.getAssignee() == null ? null : c.getAssignee().getFullname(), c.getCreatedAt(), c.getUpdatedAt(),
                c.getResolvedAt(), c.getClosedAt(), c.getResolution(), c.getRating(), c.getFeedback(), age,
                status.next().stream().map(ComplaintStatus::name).toList(), canRate, c.getResponseDueAt(), c.getResolutionDueAt(),
                c.getFirstRespondedAt(), overdue, reopenUntil, actions);
    }
}
