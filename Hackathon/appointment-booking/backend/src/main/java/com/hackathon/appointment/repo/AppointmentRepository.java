package com.hackathon.appointment.repo;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.appointment.entity.Appointment;
import com.hackathon.appointment.entity.AppointmentStatus;
import com.hackathon.appointment.entity.Provider;
import com.hackathon.appointment.entity.Slot;
import com.hackathon.appointment.entity.User;

public interface AppointmentRepository extends JpaRepository<Appointment, Long> {

    /** Plain values, so the appointment is not loaded before the slot row is locked. */
    interface Peek {
        Long getSlotId();

        String getCustomerUsername();

        String getProviderUsername();
    }

    @Query("select a.slot.id as slotId, a.customer.username as customerUsername, a.slot.provider.user.username as providerUsername from Appointment a where a.id = :id")
    Optional<Peek> peek(@Param("id") Long id);

    @EntityGraph(attributePaths = { "slot", "slot.provider", "slot.provider.user", "customer" })
    Optional<Appointment> findDetailedById(Long id);

    boolean existsBySlotAndStatusIn(Slot slot, Collection<AppointmentStatus> statuses);

    /** How many appointments the customer holds that have not started yet, with one provider or (null) any. */
    @Query("select count(a) from Appointment a where a.customer = :customer and a.status in :statuses and a.slot.startTime > :now "
            + "and (:providerId is null or a.slot.provider.id = :providerId)")
    long countUpcoming(@Param("customer") User customer, @Param("statuses") Collection<AppointmentStatus> statuses,
                       @Param("now") LocalDateTime now, @Param("providerId") Long providerId);

    @Query("select count(a) from Appointment a where a.customer = :customer and a.id <> :except and a.status in :statuses "
            + "and a.slot.startTime < :end and a.slot.endTime > :start")
    long countOtherOverlapping(@Param("customer") User customer, @Param("except") Long except,
                               @Param("statuses") Collection<AppointmentStatus> statuses, @Param("start") LocalDateTime start,
                               @Param("end") LocalDateTime end);

    @Query("select a.id from Appointment a where a.status = com.hackathon.appointment.entity.AppointmentStatus.PENDING and a.expiresAt <= :now")
    List<Long> expiredIds(@Param("now") LocalDateTime now);

    @EntityGraph(attributePaths = "slot")
    @Query("select a from Appointment a where a.status = com.hackathon.appointment.entity.AppointmentStatus.PENDING and a.expiresAt is null")
    List<Appointment> pendingWithoutExpiry();

    @Query("select a.id from Appointment a where a.slot.provider = :provider and a.status in :statuses and a.slot.startTime >= :from "
            + "and a.slot.startTime < :to order by a.slot.startTime")
    List<Long> idsFor(@Param("provider") Provider provider, @Param("statuses") Collection<AppointmentStatus> statuses,
                      @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /** Erases booking notes of appointments that ended before the cutoff. */
    @org.springframework.data.jpa.repository.Modifying
    @Query("update Appointment a set a.reason = null where a.reason is not null and a.slot.id in "
            + "(select s.id from Slot s where s.endTime < :cutoff)")
    int eraseNotesBefore(@Param("cutoff") LocalDateTime cutoff);

    /** The customer's own live appointments that overlap [start, end), whoever the provider is. */
    @Query("select count(a) from Appointment a where a.customer = :customer and a.status in :statuses and a.slot.startTime < :end and a.slot.endTime > :start")
    long countOwnOverlapping(@Param("customer") User customer, @Param("statuses") Collection<AppointmentStatus> statuses,
                             @Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @EntityGraph(attributePaths = { "slot", "slot.provider", "slot.provider.user", "customer" })
    @Query("select a from Appointment a where a.status in :statuses and a.slot.startTime >= :from and a.slot.startTime < :to")
    List<Appointment> findLiveBetween(@Param("statuses") Collection<AppointmentStatus> statuses, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @EntityGraph(attributePaths = { "slot", "slot.provider", "slot.provider.user", "customer" })
    @Query("select a from Appointment a where a.slot.provider = :provider and a.slot.startTime >= :from and a.slot.startTime < :to")
    List<Appointment> findForProviderBetween(@Param("provider") Provider provider, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @EntityGraph(attributePaths = { "slot", "slot.provider", "slot.provider.user", "customer" })
    @Query("select a from Appointment a where a.slot.provider = :provider order by a.slot.startTime")
    List<Appointment> findAllForProvider(@Param("provider") Provider provider);

    @EntityGraph(attributePaths = { "slot", "slot.provider", "slot.provider.user", "customer" })
    List<Appointment> findByCustomerOrderBySlotStartTimeAsc(User customer);

    /** The live appointment on a slot, if any (at most one exists). */
    @EntityGraph(attributePaths = { "slot", "slot.provider", "slot.provider.user", "customer" })
    Optional<Appointment> findFirstBySlotAndStatusIn(Slot slot, Collection<AppointmentStatus> statuses);

    /** The appointments with these ids, with slot, provider and customer loaded in one query. The caller restores the order. */
    @EntityGraph(attributePaths = { "slot", "slot.provider", "slot.provider.user", "customer" })
    List<Appointment> findByIdIn(Collection<Long> ids);

    /**
     * Ids of a provider's appointments in the given statuses and time range that match the search ("%text%", lower case: the customer's
     * name or username, the note, or the number AP-3053), pending first and then by start time. Filtering and paging happen in SQL.
     */
    @Query("""
            select a.id from Appointment a join a.slot s join a.customer c
            where s.provider = :provider and a.status in :statuses and s.startTime >= :from and s.startTime < :to
              and (lower(c.fullname) like :q or lower(c.username) like :q or lower(coalesce(a.reason, '')) like :q
                   or lower(concat('ap-', cast(a.id + 3000 as string))) like :q)
            order by case when a.status = :pending then 0 else 1 end, s.startTime asc
            """)
    List<Long> providerAppointmentIds(@Param("provider") Provider provider, @Param("statuses") Collection<AppointmentStatus> statuses,
                                      @Param("pending") AppointmentStatus pending, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to,
                                      @Param("q") String q, Pageable pageable);

    /** A customer's live appointments that have not ended, soonest first. */
    @Query("select a.id from Appointment a join a.slot s where a.customer = :customer and a.status in :live and s.endTime > :now order by s.startTime asc")
    List<Long> upcomingIds(@Param("customer") User customer, @Param("live") Collection<AppointmentStatus> live, @Param("now") LocalDateTime now, Pageable pageable);

    /** Everything else of a customer's (cancelled, or over), most recent first. */
    @Query("select a.id from Appointment a join a.slot s where a.customer = :customer and (a.status not in :live or s.endTime <= :now) order by s.startTime desc")
    List<Long> previousIds(@Param("customer") User customer, @Param("live") Collection<AppointmentStatus> live, @Param("now") LocalDateTime now, Pageable pageable);

    // ---------- the provider dashboard: counts in SQL, only the next few rows loaded ----------

    @Query("select count(a) from Appointment a where a.slot.provider = :provider and a.status in :statuses and a.slot.startTime >= :from and a.slot.startTime < :to")
    long countLive(@Param("provider") Provider provider, @Param("statuses") Collection<AppointmentStatus> statuses, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("select count(a) from Appointment a where a.slot.provider = :provider and a.status = :status and a.slot.startTime > :now")
    long countAhead(@Param("provider") Provider provider, @Param("status") AppointmentStatus status, @Param("now") LocalDateTime now);

    @EntityGraph(attributePaths = { "slot", "slot.provider", "slot.provider.user", "customer" })
    @Query("select a from Appointment a where a.slot.provider = :provider and a.status in :statuses and a.slot.startTime > :now order by a.slot.startTime")
    List<Appointment> nextLive(@Param("provider") Provider provider, @Param("statuses") Collection<AppointmentStatus> statuses, @Param("now") LocalDateTime now, Pageable pageable);
}
