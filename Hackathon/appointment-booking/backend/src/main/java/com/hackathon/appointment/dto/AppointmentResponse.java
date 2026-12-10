package com.hackathon.appointment.dto;

import java.time.LocalDateTime;

import com.hackathon.appointment.entity.Appointment;
import com.hackathon.appointment.entity.AppointmentStatus;

public record AppointmentResponse(Long id, String number, Long slotId, Long providerId, String providerName, String providerTitle, String location,
                                  String customerName, String customerUsername, LocalDateTime start, LocalDateTime end, long minutes, String status,
                                  String reason, LocalDateTime createdAt, LocalDateTime confirmedAt, String confirmedBy, LocalDateTime cancelledAt,
                                  String cancelledBy, String cancelReason, String phase, boolean canCancel, boolean canConfirm,
                                  LocalDateTime expiresAt, boolean awaitingCustomer, boolean lateCancel, int noticeHours, boolean cancelIsLate,
                                  boolean canReschedule, boolean canAccept, boolean canRecordOutcome) {

    public static AppointmentResponse of(Appointment a, LocalDateTime now) {
        var s = a.getSlot();
        var p = s.getProvider();
        AppointmentStatus status = a.getStatus();
        boolean live = status == AppointmentStatus.PENDING || status == AppointmentStatus.CONFIRMED;
        boolean ahead = s.getStartTime().isAfter(now);
        boolean beforeNotice = s.getStartTime().isAfter(now.plusHours(p.getNoticeHours()));
        boolean attended = status == AppointmentStatus.CONFIRMED || status == AppointmentStatus.COMPLETED || status == AppointmentStatus.NO_SHOW;
        String phase = s.getEndTime().isBefore(now) ? "PAST" : s.getStartTime().isBefore(now) ? "NOW" : "UPCOMING";
        return new AppointmentResponse(a.getId(), "AP-" + (3000 + a.getId()), s.getId(), p.getId(), p.getUser().getFullname(), p.getTitle(), p.getLocation(),
                a.getCustomer().getFullname(), a.getCustomer().getUsername(), s.getStartTime(), s.getEndTime(), s.minutes(), status.name(),
                a.getReason(), a.getCreatedAt(), a.getConfirmedAt(), a.getConfirmedBy(), a.getCancelledAt(), a.getCancelledBy(), a.getCancelReason(), phase,
                live && ahead,
                status == AppointmentStatus.PENDING && !a.isAwaitingCustomer() && ahead,
                status == AppointmentStatus.PENDING ? a.getExpiresAt() : null,
                status == AppointmentStatus.PENDING && a.isAwaitingCustomer(), a.isLateCancel(), p.getNoticeHours(), live && ahead && !beforeNotice,
                live && beforeNotice,
                status == AppointmentStatus.PENDING && a.isAwaitingCustomer() && ahead,
                attended && !ahead);
    }
}
