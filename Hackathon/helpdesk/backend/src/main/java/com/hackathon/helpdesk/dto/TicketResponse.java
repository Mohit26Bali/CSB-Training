package com.hackathon.helpdesk.dto;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import com.hackathon.helpdesk.config.Sla;
import com.hackathon.helpdesk.entity.Ticket;
import com.hackathon.helpdesk.entity.TicketStatus;

/**
 * number is the readable reference (HD-1042). slaState: ON_TRACK, AT_RISK (under a quarter of the time left) or BREACHED while support has to
 * act, PAUSED while waiting for the employee, then MET or MISSED once resolved. hoursLeft counts SLA time and is negative when overdue.
 * employeeActions is what the requester may do now.
 */
public record TicketResponse(Long id, String number, String title, String description, String category, String priority,
                             String status, String requesterUsername, String requesterName, String assigneeUsername,
                             String assigneeName, LocalDateTime createdAt, LocalDateTime updatedAt, LocalDateTime dueAt,
                             LocalDateTime resolvedAt, LocalDateTime closedAt, String resolution, String slaState,
                             long hoursLeft, List<String> allowedNext, long commentCount, LocalDateTime reopenUntil,
                             List<String> employeeActions) {

    public static String numberOf(Long id) {
        return "HD-" + (1000 + id);
    }

    public static String slaState(Ticket t, LocalDateTime now, Sla sla) {
        TicketStatus status = t.getStatus();
        if (status == TicketStatus.WAITING_ON_EMPLOYEE || status == TicketStatus.CANCELLED) {
            return "PAUSED";
        }
        if (status.isActive()) {
            if (now.isAfter(t.getDueAt())) {
                return "BREACHED";
            }
            long total = t.getPriority().getSlaHours() * 60L;
            return sla.between(t.getPriority(), now, t.getDueAt()) * 4 < total ? "AT_RISK" : "ON_TRACK";
        }
        LocalDateTime done = t.getResolvedAt() != null ? t.getResolvedAt() : t.getClosedAt();
        return done != null && !done.isAfter(t.getDueAt()) ? "MET" : "MISSED";
    }

    public static TicketResponse from(Ticket t, long commentCount, LocalDateTime now, Sla sla, int reopenDays) {
        TicketStatus status = t.getStatus();
        boolean timed = status == TicketStatus.OPEN || status == TicketStatus.IN_PROGRESS;
        long hoursLeft = timed ? sla.between(t.getPriority(), now, t.getDueAt()) / 60 : 0;
        LocalDateTime reopenUntil = status == TicketStatus.RESOLVED && t.getResolvedAt() != null ? t.getResolvedAt().plusDays(reopenDays) : null;
        List<String> actions = new ArrayList<>();
        if (status == TicketStatus.OPEN) {
            actions.add("CANCEL");
        }
        if (status == TicketStatus.RESOLVED) {
            actions.add("CONFIRM");
            if (reopenUntil != null && now.isBefore(reopenUntil)) {
                actions.add("REOPEN");
            }
        }
        return new TicketResponse(t.getId(), numberOf(t.getId()), t.getTitle(), t.getDescription(), t.getCategory().name(),
                t.getPriority().name(), status.name(), t.getRequester().getUsername(), t.getRequester().getFullname(),
                t.getAssignee() == null ? null : t.getAssignee().getUsername(),
                t.getAssignee() == null ? null : t.getAssignee().getFullname(), t.getCreatedAt(), t.getUpdatedAt(),
                t.getDueAt(), t.getResolvedAt(), t.getClosedAt(), t.getResolution(), slaState(t, now, sla), hoursLeft,
                status.next().stream().map(TicketStatus::name).toList(), commentCount, reopenUntil, actions);
    }
}
