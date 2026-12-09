package com.hackathon.maintenance.repo;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.maintenance.entity.Category;
import com.hackathon.maintenance.entity.MaintenanceRequest;
import com.hackathon.maintenance.entity.Priority;
import com.hackathon.maintenance.entity.RequestStatus;
import com.hackathon.maintenance.entity.User;

import jakarta.persistence.LockModeType;

public interface MaintenanceRequestRepository extends JpaRepository<MaintenanceRequest, Long> {

    @EntityGraph(attributePaths = { "resident", "technician" })
    List<MaintenanceRequest> findByResidentOrderByCreatedAtDesc(User resident);

    @EntityGraph(attributePaths = { "resident", "technician" })
    List<MaintenanceRequest> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = { "resident", "technician" })
    Optional<MaintenanceRequest> findWithPeopleById(Long id);

    @EntityGraph(attributePaths = { "resident", "technician" })
    List<MaintenanceRequest> findByIdIn(Collection<Long> ids);

    /** Row lock so two managers cannot change the same request at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from MaintenanceRequest r where r.id = :id")
    Optional<MaintenanceRequest> findByIdForUpdate(@Param("id") Long id);

    /**
     * The manager's queue, as ids in display order (the rows are fetched afterwards). term is a lower-case LIKE pattern with '!' as the
     * escape, or null; idMatch is the id a reference such as MR-3042 stands for, or null. aging is FRESH, AGING or STALE (active requests
     * only; t2 and t5 are "two days ago" and "five days ago"). sort is urgency (active first, the most urgent then the oldest; finished last,
     * newest first), oldest, newest or overdue (the earliest due first).
     */
    @Query("select r.id from MaintenanceRequest r join r.resident u where (:status is null or r.status = :status) "
            + "and (:active is null or (:active = true and r.status in :activeStatuses) or (:active = false and r.status not in :activeStatuses)) "
            + "and (:priority is null or r.priority = :priority) and (:category is null or r.category = :category) "
            + "and (:technicianId is null or r.technician.id = :technicianId) "
            + "and (:aging is null or (r.status in :activeStatuses and ((:aging = 'FRESH' and r.createdAt > :t2) "
            + "or (:aging = 'AGING' and r.createdAt <= :t2 and r.createdAt > :t5) or (:aging = 'STALE' and r.createdAt <= :t5)))) "
            + "and (:overdue is null or (:overdue = true and r.status in :activeStatuses and r.dueAt < :now)) "
            + "and (:term is null or lower(r.location) like :term escape '!' or lower(r.description) like :term escape '!' "
            + "or lower(u.fullname) like :term escape '!' or r.id = :idMatch) "
            + "order by case when (:sort = 'urgency' or :sort = 'overdue') and r.status not in :activeStatuses then 1 else 0 end asc, "
            + "case when :sort = 'urgency' and r.status in :activeStatuses then "
            + "(case r.priority when com.hackathon.maintenance.entity.Priority.EMERGENCY then 3 when com.hackathon.maintenance.entity.Priority.HIGH then 2 "
            + "when com.hackathon.maintenance.entity.Priority.MEDIUM then 1 else 0 end) end desc, "
            + "case when :sort = 'urgency' and r.status in :activeStatuses then r.createdAt end asc, "
            + "case when :sort = 'overdue' and r.status in :activeStatuses then r.dueAt end asc, "
            + "case when :sort = 'oldest' then r.createdAt end asc, r.createdAt desc, r.id desc")
    List<Long> queueIds(@Param("status") RequestStatus status, @Param("active") Boolean active, @Param("activeStatuses") Collection<RequestStatus> activeStatuses,
                        @Param("priority") Priority priority, @Param("category") Category category, @Param("technicianId") Long technicianId,
                        @Param("aging") String aging, @Param("t2") LocalDateTime t2, @Param("t5") LocalDateTime t5,
                        @Param("overdue") Boolean overdue, @Param("now") LocalDateTime now, @Param("term") String term,
                        @Param("idMatch") Long idMatch, @Param("sort") String sort, Pageable page);

    /** A resident's own requests, newest first. */
    @Query("select r.id from MaintenanceRequest r where r.resident = :resident and (:status is null or r.status = :status) "
            + "and (:term is null or lower(r.location) like :term escape '!' or lower(r.description) like :term escape '!' or r.id = :idMatch) "
            + "order by r.createdAt desc, r.id desc")
    List<Long> mineIds(@Param("resident") User resident, @Param("status") RequestStatus status, @Param("term") String term,
                       @Param("idMatch") Long idMatch, Pageable page);

    /** Active requests of the same kind in the same place, for "this has already been reported". */
    @Query("select r from MaintenanceRequest r where r.category = :category and lower(trim(r.location)) = :location "
            + "and r.status in :activeStatuses order by r.createdAt asc, r.id asc")
    List<MaintenanceRequest> similar(@Param("category") Category category, @Param("location") String location,
                                     @Param("activeStatuses") Collection<RequestStatus> activeStatuses);

    // ---------- counts, grouped in the database ----------

    @Query("select r.status, count(r) from MaintenanceRequest r group by r.status")
    List<Object[]> countByStatus();

    @Query("select count(r) from MaintenanceRequest r where r.status in :statuses and r.dueAt < :now")
    long countOverdue(@Param("statuses") Collection<RequestStatus> statuses, @Param("now") LocalDateTime now);

    @Query("select count(r) from MaintenanceRequest r where r.status in :statuses and r.createdAt > :after")
    long countCreatedAfter(@Param("statuses") Collection<RequestStatus> statuses, @Param("after") LocalDateTime after);

    @Query("select count(r) from MaintenanceRequest r where r.status in :statuses and r.createdAt <= :after and r.createdAt > :before")
    long countCreatedBetween(@Param("statuses") Collection<RequestStatus> statuses, @Param("before") LocalDateTime before, @Param("after") LocalDateTime after);

    @Query("select count(r) from MaintenanceRequest r where r.status in :statuses and r.createdAt <= :before")
    long countCreatedBefore(@Param("statuses") Collection<RequestStatus> statuses, @Param("before") LocalDateTime before);

    long countByPriorityAndStatusIn(Priority priority, Collection<RequestStatus> statuses);

    /** (category, status, count) for the category figures. */
    @Query("select r.category, r.status, count(r) from MaintenanceRequest r group by r.category, r.status")
    List<Object[]> countByCategoryAndStatus();

    /** (technician id, active jobs) for every technician with at least one. */
    @Query("select r.technician.id, count(r) from MaintenanceRequest r where r.technician is not null and r.status in :statuses group by r.technician.id")
    List<Object[]> activeJobsByTechnician(@Param("statuses") Collection<RequestStatus> statuses);

    @Query("select count(r) from MaintenanceRequest r where r.technician.id = :technicianId and r.status in :statuses")
    long countActiveJobs(@Param("technicianId") Long technicianId, @Param("statuses") Collection<RequestStatus> statuses);

    /** (created, resolved) of every request that was resolved, for the average time to resolve. */
    @Query("select r.createdAt, r.resolvedAt from MaintenanceRequest r where r.resolvedAt is not null")
    List<Object[]> resolutionTimes();

    @EntityGraph(attributePaths = { "resident", "technician" })
    List<MaintenanceRequest> findByDueAtIsNull();
}
