package com.hackathon.visitors.repo;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.visitors.entity.User;
import com.hackathon.visitors.entity.Visit;
import com.hackathon.visitors.entity.VisitStatus;

import jakarta.persistence.LockModeType;

public interface VisitRepository extends JpaRepository<Visit, Long> {

    boolean existsByPassCode(String passCode);

    List<Visit> findByHostAndExpectedDateAndStatusNot(User host, LocalDate expectedDate, VisitStatus status);

    /** The gate list for one day: inside first, then expected by time. */
    @EntityGraph(attributePaths = "host")
    @Query("select v from Visit v where (:day is null or v.expectedDate = :day) and (:status is null or v.status = :status) and "
            + "(:term is null or lower(v.visitorName) like :term escape '!' or lower(v.passCode) like :term escape '!' "
            + "or lower(v.company) like :term escape '!' or lower(v.host.fullname) like :term escape '!' or (:phone is not null and v.phone like :phone)) "
            + "order by case v.status when com.hackathon.visitors.entity.VisitStatus.CHECKED_IN then 0 "
            + "when com.hackathon.visitors.entity.VisitStatus.EXPECTED then 1 when com.hackathon.visitors.entity.VisitStatus.CHECKED_OUT then 2 else 3 end, "
            + "v.expectedDate asc, v.expectedTime asc nulls last, v.id")
    List<Visit> gate(@Param("day") LocalDate day, @Param("status") VisitStatus status, @Param("term") String term,
            @Param("phone") String phone, Pageable pageable);

    /** A search across all days: newest day first within each group. */
    @EntityGraph(attributePaths = "host")
    @Query("select v from Visit v where (:day is null or v.expectedDate = :day) and (:status is null or v.status = :status) and "
            + "(:term is null or lower(v.visitorName) like :term escape '!' or lower(v.passCode) like :term escape '!' "
            + "or lower(v.company) like :term escape '!' or lower(v.host.fullname) like :term escape '!' or (:phone is not null and v.phone like :phone)) "
            + "order by case v.status when com.hackathon.visitors.entity.VisitStatus.CHECKED_IN then 0 "
            + "when com.hackathon.visitors.entity.VisitStatus.EXPECTED then 1 when com.hackathon.visitors.entity.VisitStatus.CHECKED_OUT then 2 else 3 end, "
            + "v.expectedDate desc, v.expectedTime asc nulls last, v.id")
    List<Visit> gateAllDays(@Param("day") LocalDate day, @Param("status") VisitStatus status, @Param("term") String term,
            @Param("phone") String phone, Pageable pageable);

    @EntityGraph(attributePaths = "host")
    @Query("select v from Visit v where v.host.id = :hostId and (:status is null or v.status = :status) and "
            + "(:term is null or lower(v.visitorName) like :term escape '!' or lower(v.passCode) like :term escape '!' "
            + "or lower(v.company) like :term escape '!' or lower(v.host.fullname) like :term escape '!' or (:phone is not null and v.phone like :phone)) "
            + "and (:when is null or (:when = 'TODAY' and v.expectedDate = :today and v.status <> com.hackathon.visitors.entity.VisitStatus.CANCELLED) "
            + "or (:when = 'UPCOMING' and v.expectedDate >= :today and v.status = com.hackathon.visitors.entity.VisitStatus.EXPECTED) "
            + "or (:when = 'HISTORY' and (v.status in (com.hackathon.visitors.entity.VisitStatus.CHECKED_OUT, com.hackathon.visitors.entity.VisitStatus.CANCELLED, com.hackathon.visitors.entity.VisitStatus.REFUSED) "
            + "or (v.status = com.hackathon.visitors.entity.VisitStatus.EXPECTED and v.expectedDate < :today)))) order by v.expectedDate desc, v.createdAt desc, v.id desc")
    List<Visit> mine(@Param("hostId") Long hostId, @Param("status") VisitStatus status, @Param("term") String term,
            @Param("phone") String phone, @Param("when") String when, @Param("today") LocalDate today, Pageable pageable);

    @Query("select count(v) from Visit v where v.host.id = :hostId and (:status is null or v.status = :status) and "
            + "(:term is null or lower(v.visitorName) like :term escape '!' or lower(v.passCode) like :term escape '!' "
            + "or lower(v.company) like :term escape '!' or lower(v.host.fullname) like :term escape '!' or (:phone is not null and v.phone like :phone)) "
            + "and (:when is null or (:when = 'TODAY' and v.expectedDate = :today and v.status <> com.hackathon.visitors.entity.VisitStatus.CANCELLED) "
            + "or (:when = 'UPCOMING' and v.expectedDate >= :today and v.status = com.hackathon.visitors.entity.VisitStatus.EXPECTED) "
            + "or (:when = 'HISTORY' and (v.status in (com.hackathon.visitors.entity.VisitStatus.CHECKED_OUT, com.hackathon.visitors.entity.VisitStatus.CANCELLED, com.hackathon.visitors.entity.VisitStatus.REFUSED) "
            + "or (v.status = com.hackathon.visitors.entity.VisitStatus.EXPECTED and v.expectedDate < :today))))")
    long countMine(@Param("hostId") Long hostId, @Param("status") VisitStatus status, @Param("term") String term,
            @Param("phone") String phone, @Param("when") String when, @Param("today") LocalDate today);

    /** Still inside although they came in before the given moment. */
    @EntityGraph(attributePaths = "host")
    @Query("select v from Visit v where v.status = com.hackathon.visitors.entity.VisitStatus.CHECKED_IN and v.checkedInAt < :before order by v.checkedInAt")
    List<Visit> insideSince(@Param("before") LocalDateTime before);

    @EntityGraph(attributePaths = "host")
    List<Visit> findByHostAndStatusOrderByCheckedInAtDesc(User host, VisitStatus status);

    long countByStatus(VisitStatus status);

    /** [expected date, status, how many, how many of them were let in]. */
    @Query("select v.expectedDate, v.status, count(v), count(v.checkedInAt) from Visit v "
            + "where v.expectedDate >= :from and v.expectedDate <= :to group by v.expectedDate, v.status")
    List<Object[]> countsByDay(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("select v.host.fullname, count(v) from Visit v where v.expectedDate = :day "
            + "and v.status <> com.hackathon.visitors.entity.VisitStatus.CANCELLED group by v.host.id, v.host.fullname "
            + "order by count(v) desc, v.host.fullname")
    List<Object[]> hostsOn(@Param("day") LocalDate day, Pageable pageable);

    /** [in, out] of finished visits, for the average length. */
    @Query("select v.checkedInAt, v.checkedOutAt from Visit v where v.status = com.hackathon.visitors.entity.VisitStatus.CHECKED_OUT "
            + "and v.checkedInAt is not null and v.checkedOutAt is not null")
    List<Object[]> finishedTimes();

    @EntityGraph(attributePaths = { "host" })
    Optional<Visit> findWithHostByPassCode(String passCode);

    @EntityGraph(attributePaths = { "host" })
    Optional<Visit> findWithHostById(Long id);

    /** Row lock so two guards (or a guard and the host cancelling) cannot change one visit at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from Visit v where v.id = :id")
    Optional<Visit> findByIdForUpdate(@Param("id") Long id);
}
