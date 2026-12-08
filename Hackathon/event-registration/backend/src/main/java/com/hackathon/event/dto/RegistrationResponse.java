package com.hackathon.event.dto;

import java.time.LocalDateTime;

import com.hackathon.event.entity.Registration;
import com.hackathon.event.entity.RegistrationStatus;

/**
 * waitlistPosition is 1-based and only set for WAITLISTED registrations. promotedAt is when a seat came from the waitlist.
 * cancelledByOrganiser is true when an admin removed the person or cancelled the event; cancelReason then says why. The event's own
 * cancelReason, and where and when it used to be if it was moved, are included so a registration can say what changed.
 */
public record RegistrationResponse(Long id, Long eventId, String eventTitle, String eventCategory, String venue,
                                   LocalDateTime startsAt, String eventStatus, String username, String fullname,
                                   String status, Integer waitlistPosition, LocalDateTime registeredAt,
                                   LocalDateTime endsAt, LocalDateTime promotedAt, String cancelledBy, String cancelReason,
                                   LocalDateTime cancelledAt, boolean cancelledByOrganiser, String eventCancelReason,
                                   LocalDateTime previousStartsAt, String previousVenue, LocalDateTime changedAt) {

    public static RegistrationResponse from(Registration r, Integer waitlistPosition) {
        boolean organiser = r.getStatus() == RegistrationStatus.CANCELLED && r.getCancelledBy() != null
                && !r.getCancelledBy().equals(r.getUser().getUsername());
        return new RegistrationResponse(r.getId(), r.getEvent().getId(), r.getEvent().getTitle(),
                r.getEvent().getCategory(), r.getEvent().getVenue(), r.getEvent().getStartsAt(),
                r.getEvent().getStatus().name(), r.getUser().getUsername(), r.getUser().getFullname(),
                r.getStatus().name(), waitlistPosition, r.getRegisteredAt(), r.getEvent().getEndsAt(), r.getPromotedAt(),
                r.getCancelledBy(), r.getCancelReason(), r.getCancelledAt(), organiser, r.getEvent().getCancelReason(),
                r.getEvent().getPreviousStartsAt(), r.getEvent().getPreviousVenue(), r.getEvent().getChangedAt());
    }
}
