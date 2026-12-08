package com.hackathon.event.repo;

import java.util.Collection;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.event.entity.Event;
import com.hackathon.event.entity.Registration;
import com.hackathon.event.entity.RegistrationStatus;
import com.hackathon.event.entity.User;

public interface RegistrationRepository extends JpaRepository<Registration, Long> {

    /** Plain values only, so the registration itself is not loaded before the event row is locked. */
    interface Peek {
        Long getEventId();

        String getUsername();
    }

    @Query("select r.event.id as eventId, r.user.username as username from Registration r where r.id = :id")
    Optional<Peek> peek(@Param("id") Long id);

    Optional<Registration> findByEventAndUser(Event event, User user);

    long countByEventAndStatus(Event event, RegistrationStatus status);

    Optional<Registration> findFirstByEventAndStatusOrderByRegisteredAtAscIdAsc(Event event, RegistrationStatus status);

    @EntityGraph(attributePaths = { "event", "user" })
    List<Registration> findByUserOrderByRegisteredAtDesc(User user);

    @EntityGraph(attributePaths = { "event", "user" })
    List<Registration> findByStatusIn(Collection<RegistrationStatus> statuses);

    @EntityGraph(attributePaths = { "event", "user" })
    List<Registration> findByEventAndStatusIn(Event event, Collection<RegistrationStatus> statuses);

    @EntityGraph(attributePaths = { "event", "user" })
    List<Registration> findByEventInAndStatus(Collection<Event> events, RegistrationStatus status);

    @EntityGraph(attributePaths = { "event", "user" })
    List<Registration> findByIdIn(Collection<Long> ids);

    /** (event id, status, count) for these events, one row per status. */
    @Query("select r.event.id, r.status, count(r) from Registration r where r.event.id in :ids and r.status in :statuses group by r.event.id, r.status")
    List<Object[]> countsForEvents(@Param("ids") Collection<Long> ids, @Param("statuses") Collection<RegistrationStatus> statuses);

    /** (event id, status, count) for every event. */
    @Query("select r.event.id, r.status, count(r) from Registration r where r.status in :statuses group by r.event.id, r.status")
    List<Object[]> countsAll(@Param("statuses") Collection<RegistrationStatus> statuses);

    /** The caller's own registrations at these events. */
    @EntityGraph(attributePaths = { "event", "user" })
    @Query("select r from Registration r where r.user.username = :username and r.event.id in :ids and r.status in :statuses")
    List<Registration> mineInEvents(@Param("username") String username, @Param("ids") Collection<Long> ids,
                                    @Param("statuses") Collection<RegistrationStatus> statuses);

    /** The caller's live registrations at events that are still on, to check them against an event for a clash. */
    @EntityGraph(attributePaths = { "event", "user" })
    @Query("select r from Registration r where r.user.username = :username and r.status in :statuses "
            + "and r.event.status <> com.hackathon.event.entity.EventStatus.CANCELLED and r.event.endsAt > :now")
    List<Registration> liveOfUser(@Param("username") String username, @Param("statuses") Collection<RegistrationStatus> statuses,
                                  @Param("now") LocalDateTime now);

    /** The user's live registrations at other events that overlap [start, end). */
    @EntityGraph(attributePaths = { "event", "user" })
    @Query("select r from Registration r where r.user = :user and r.status in :statuses and r.event.id <> :eventId "
            + "and r.event.status <> com.hackathon.event.entity.EventStatus.CANCELLED and r.event.startsAt < :end and r.event.endsAt > :start "
            + "order by r.event.startsAt")
    List<Registration> overlapping(@Param("user") User user, @Param("statuses") Collection<RegistrationStatus> statuses,
                                   @Param("eventId") Long eventId, @Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    /** Participants: confirmed first, then the waitlist in order. term is a lower-case LIKE pattern with '!' as the escape, or null. */
    @Query("select r.id from Registration r join r.user u where r.event = :event and r.status in :statuses "
            + "and (:term is null or lower(u.fullname) like :term escape '!' or lower(u.username) like :term escape '!') "
            + "order by case when r.status = com.hackathon.event.entity.RegistrationStatus.CONFIRMED then 0 else 1 end, r.registeredAt, r.id")
    List<Long> participantIds(@Param("event") Event event, @Param("statuses") Collection<RegistrationStatus> statuses,
                              @Param("term") String term, Pageable page);

    /**
     * An employee's own registrations by event start. Live ones, plus those an organiser ended (the event was cancelled or they were
     * removed) in the last 30 days. scope is ALL, UPCOMING (event not started) or PAST.
     */
    @Query("select r.id from Registration r join r.event e where r.user = :user and (r.status in :live or (r.status = "
            + "com.hackathon.event.entity.RegistrationStatus.CANCELLED and r.cancelledBy is not null and r.cancelledBy <> :username "
            + "and r.cancelledAt > :since)) and (:scope = 'ALL' or (:scope = 'UPCOMING' and e.startsAt > :now) or (:scope = 'PAST' and e.startsAt <= :now)) "
            + "order by e.startsAt, r.id")
    List<Long> mineIds(@Param("user") User user, @Param("username") String username,
                       @Param("live") Collection<RegistrationStatus> live, @Param("since") LocalDateTime since,
                       @Param("scope") String scope, @Param("now") LocalDateTime now, Pageable page);

    /** (event id, registration id) of the waitlist of these events, in order: a person's place is their index per event plus one. */
    @Query("select r.event.id, r.id from Registration r where r.event.id in :ids and r.status = com.hackathon.event.entity.RegistrationStatus.WAITLISTED "
            + "order by r.registeredAt, r.id")
    List<Object[]> waitlistRows(@Param("ids") Collection<Long> ids);

    /** How many people are ahead of this one on the waitlist. */
    @Query("select count(r) from Registration r where r.event = :event and r.status = com.hackathon.event.entity.RegistrationStatus.WAITLISTED "
            + "and (r.registeredAt < :at or (r.registeredAt = :at and r.id < :id))")
    long countWaitlistAhead(@Param("event") Event event, @Param("at") LocalDateTime at, @Param("id") Long id);
}
