package com.hackathon.event.repo;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.event.entity.Event;
import com.hackathon.event.entity.EventStatus;

import jakarta.persistence.LockModeType;

public interface EventRepository extends JpaRepository<Event, Long> {

    List<Event> findByStatusOrderByStartsAtAsc(EventStatus status);

    List<Event> findAllByOrderByStartsAtDesc();

    List<Event> findByIdIn(Collection<Long> ids);

    /**
     * Published events that have not started, soonest first. category is lower case or null; term is a lower-case LIKE pattern with '!'
     * as the escape, or null.
     */
    @Query("select e.id from Event e where e.status = com.hackathon.event.entity.EventStatus.PUBLISHED and e.startsAt > :now "
            + "and (:category is null or lower(e.category) = :category) and (:term is null or lower(e.title) like :term escape '!' "
            + "or lower(e.venue) like :term escape '!' or lower(e.description) like :term escape '!') order by e.startsAt, e.id")
    List<Long> upcomingIds(@Param("now") LocalDateTime now, @Param("category") String category, @Param("term") String term, Pageable page);

    /** The admin's events, latest start first. */
    @Query("select e.id from Event e where (:status is null or e.status = :status) and (:term is null or lower(e.title) like :term escape '!' "
            + "or lower(e.venue) like :term escape '!') order by e.startsAt desc, e.id desc")
    List<Long> adminIds(@Param("status") EventStatus status, @Param("term") String term, Pageable page);

    /** Row lock: registrations, cancellations and capacity changes for one event are handled one at a time. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Event e where e.id = :id")
    Optional<Event> findByIdForUpdate(@Param("id") Long id);
}
