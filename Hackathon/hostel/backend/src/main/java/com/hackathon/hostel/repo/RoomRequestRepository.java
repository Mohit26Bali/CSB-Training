package com.hackathon.hostel.repo;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.hostel.entity.RequestStatus;
import com.hackathon.hostel.entity.RoomRequest;
import com.hackathon.hostel.entity.User;

public interface RoomRequestRepository extends JpaRepository<RoomRequest, Long> {

    /** Plain values, so the request itself is not loaded before the locks are taken. */
    interface Peek {
        String getStudentUsername();
    }

    @Query("select r.student.username as studentUsername from RoomRequest r where r.id = :id")
    Optional<Peek> peek(@Param("id") Long id);

    boolean existsByStudentAndStatus(User student, RequestStatus status);

    @EntityGraph(attributePaths = { "student", "room" })
    List<RoomRequest> findByStudentOrderByCreatedAtDesc(User student);

    @EntityGraph(attributePaths = { "student", "room" })
    List<RoomRequest> findAllByOrderByCreatedAtAsc();

    @EntityGraph(attributePaths = { "student", "room" })
    List<RoomRequest> findByIdIn(Collection<Long> ids);

    /**
     * The warden's list. term is a lower-case LIKE pattern with '!' as the escape, or null. Pending requests come first, oldest first
     * (the waiting list); the rest follow, newest first.
     */
    @Query("select r.id from RoomRequest r join r.student s left join r.room rm where (:status is null or r.status = :status) "
            + "and (:term is null or lower(s.fullname) like :term escape '!' or lower(s.username) like :term escape '!' "
            + "or lower(rm.number) like :term escape '!') "
            + "order by case when r.status = com.hackathon.hostel.entity.RequestStatus.PENDING then 0 else 1 end, "
            + "case when r.status = com.hackathon.hostel.entity.RequestStatus.PENDING then r.createdAt end asc, r.createdAt desc, r.id desc")
    List<Long> queueIds(@Param("status") RequestStatus status, @Param("term") String term, Pageable page);

    @Query("select r.id from RoomRequest r where r.student = :student order by r.createdAt desc, r.id desc")
    List<Long> mineIds(@Param("student") User student, Pageable page);

    /** Ids only, in waiting-list order: a request's place is its index here plus one. */
    @Query("select r.id from RoomRequest r where r.status = com.hackathon.hostel.entity.RequestStatus.PENDING order by r.createdAt, r.id")
    List<Long> pendingIds();

    /** How many pending requests are ahead of this one. */
    @Query("select count(r) from RoomRequest r where r.status = com.hackathon.hostel.entity.RequestStatus.PENDING "
            + "and (r.createdAt < :at or (r.createdAt = :at and r.id < :id))")
    long countPendingAhead(@Param("at") LocalDateTime at, @Param("id") Long id);

    long countByStatus(RequestStatus status);

    @Query("select min(r.createdAt) from RoomRequest r where r.status = com.hackathon.hostel.entity.RequestStatus.PENDING")
    LocalDateTime oldestPending();
}
