package com.hackathon.parking.repo;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.parking.entity.ParkingRequest;
import com.hackathon.parking.entity.RequestStatus;
import com.hackathon.parking.entity.User;

public interface ParkingRequestRepository extends JpaRepository<ParkingRequest, Long> {

    /** Plain values, so the request itself is not loaded before the locks are taken. */
    interface Peek {
        String getEmployeeUsername();
    }

    @Query("select r.employee.username as employeeUsername from ParkingRequest r where r.id = :id")
    Optional<Peek> peek(@Param("id") Long id);

    boolean existsByEmployeeAndStatus(User employee, RequestStatus status);

    @EntityGraph(attributePaths = { "employee", "slot" })
    List<ParkingRequest> findByEmployeeOrderByCreatedAtDesc(User employee);

    @EntityGraph(attributePaths = { "employee", "slot" })
    List<ParkingRequest> findAllByOrderByCreatedAtAsc();

    @EntityGraph(attributePaths = { "employee", "slot" })
    List<ParkingRequest> findByIdIn(Collection<Long> ids);

    /** Is this vehicle already on someone's pending request? */
    boolean existsByVehicleNumberAndStatus(String vehicleNumber, RequestStatus status);

    /**
     * The admin's list. term is a lower-case LIKE pattern with '!' as the escape, or null. Pending requests come first, oldest first
     * (the queue); the rest follow, newest first.
     */
    @Query("select r.id from ParkingRequest r join r.employee e left join r.slot s where (:status is null or r.status = :status) "
            + "and (:term is null or lower(e.fullname) like :term escape '!' or lower(e.username) like :term escape '!' "
            + "or lower(r.vehicleNumber) like :term escape '!' or lower(s.code) like :term escape '!') "
            + "order by case when r.status = com.hackathon.parking.entity.RequestStatus.PENDING then 0 else 1 end, "
            + "case when r.status = com.hackathon.parking.entity.RequestStatus.PENDING then r.createdAt end asc, r.createdAt desc, r.id desc")
    List<Long> queueIds(@Param("status") RequestStatus status, @Param("term") String term, Pageable page);

    @Query("select r.id from ParkingRequest r where r.employee = :employee order by r.createdAt desc, r.id desc")
    List<Long> mineIds(@Param("employee") User employee, Pageable page);

    /** Ids only, in queue order: a request's place is its index here plus one. */
    @Query("select r.id from ParkingRequest r where r.status = com.hackathon.parking.entity.RequestStatus.PENDING order by r.createdAt, r.id")
    List<Long> pendingIds();

    /** How many pending requests are ahead of this one. */
    @Query("select count(r) from ParkingRequest r where r.status = com.hackathon.parking.entity.RequestStatus.PENDING "
            + "and (r.createdAt < :at or (r.createdAt = :at and r.id < :id))")
    long countPendingAhead(@Param("at") LocalDateTime at, @Param("id") Long id);

    long countByStatus(RequestStatus status);

    @Query("select min(r.createdAt) from ParkingRequest r where r.status = com.hackathon.parking.entity.RequestStatus.PENDING")
    LocalDateTime oldestPending();
}
