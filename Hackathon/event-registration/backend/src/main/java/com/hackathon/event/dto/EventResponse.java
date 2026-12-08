package com.hackathon.event.dto;

import java.time.LocalDateTime;
import java.util.List;

import com.hackathon.event.entity.Event;

/**
 * myStatus / myRegistrationId describe the signed-in employee's own registration (null when there is none). clashesWith lists the
 * titles of other events the employee holds a seat at that overlap this one. cancelReason is set on a cancelled event;
 * previousStartsAt, previousVenue and changedAt say where and when a moved event used to be.
 */
public record EventResponse(Long id, String title, String category, String venue, String description,
                            LocalDateTime startsAt, LocalDateTime endsAt, int capacity, String status, long confirmed,
                            long waitlisted, long spotsLeft, boolean past, String myStatus, Long myRegistrationId,
                            List<String> clashesWith, String cancelReason, LocalDateTime previousStartsAt,
                            String previousVenue, LocalDateTime changedAt) {

    public static EventResponse from(Event e, long confirmed, long waitlisted, String myStatus, Long myRegistrationId,
                                     LocalDateTime now) {
        return from(e, confirmed, waitlisted, myStatus, myRegistrationId, now, List.of());
    }

    public static EventResponse from(Event e, long confirmed, long waitlisted, String myStatus, Long myRegistrationId,
                                     LocalDateTime now, List<String> clashesWith) {
        return new EventResponse(e.getId(), e.getTitle(), e.getCategory(), e.getVenue(), e.getDescription(),
                e.getStartsAt(), e.getEndsAt(), e.getCapacity(), e.getStatus().name(), confirmed, waitlisted,
                Math.max(0, e.getCapacity() - confirmed), e.hasStarted(now), myStatus, myRegistrationId, clashesWith,
                e.getCancelReason(), e.getPreviousStartsAt(), e.getPreviousVenue(), e.getChangedAt());
    }
}
