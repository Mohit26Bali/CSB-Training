package com.hackathon.asset.repo;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.asset.entity.Asset;
import com.hackathon.asset.entity.Assignment;
import com.hackathon.asset.entity.AssignmentStatus;
import com.hackathon.asset.entity.User;

public interface AssignmentRepository extends JpaRepository<Assignment, Long> {

    /** Plain values, so the assignment is not loaded before the asset row is locked. */
    interface Peek {
        Long getAssetId();

        String getEmployeeUsername();
    }

    @Query("select a.asset.id as assetId, a.employee.username as employeeUsername from Assignment a where a.id = :id")
    Optional<Peek> peek(@Param("id") Long id);

    @EntityGraph(attributePaths = { "asset", "employee" })
    Optional<Assignment> findDetailedById(Long id);

    @EntityGraph(attributePaths = { "asset", "employee" })
    List<Assignment> findByIdIn(Collection<Long> ids);

    @EntityGraph(attributePaths = { "asset", "employee" })
    List<Assignment> findByStatusInOrderByAssignedAtAsc(Collection<AssignmentStatus> statuses);

    @EntityGraph(attributePaths = { "asset", "employee" })
    List<Assignment> findByAssetOrderByAssignedAtDesc(Asset asset);

    @EntityGraph(attributePaths = { "asset", "employee" })
    List<Assignment> findByEmployeeOrderByAssignedAtDesc(User employee);

    long countByEmployeeAndStatusIn(User employee, Collection<AssignmentStatus> statuses);

    @EntityGraph(attributePaths = { "asset", "employee" })
    List<Assignment> findAllByOrderByAssignedAtDesc();

    /** Who holds these assets right now (only the page of the register on screen is looked up). */
    @EntityGraph(attributePaths = { "asset", "employee" })
    List<Assignment> findByAssetIdInAndStatusIn(Collection<Long> assetIds, Collection<AssignmentStatus> statuses);

    @EntityGraph(attributePaths = { "asset", "employee" })
    Optional<Assignment> findFirstByAssetIdAndStatusIn(Long assetId, Collection<AssignmentStatus> statuses);

    /**
     * The admin's queue, ids first: return requests before everything else, then the one waiting longest. q is squashed and escaped like the
     * register's; overdue limits it to open assignments past their due date.
     */
    @Query("""
            select a.id from Assignment a
            where a.status in :statuses
              and (:overdue = false or (a.dueDate is not null and a.dueDate < :today))
              and (:q is null
                   or replace(replace(lower(a.asset.assetTag), ' ', ''), '-', '') like :q escape '!'
                   or replace(replace(lower(a.asset.name), ' ', ''), '-', '') like :q escape '!'
                   or replace(replace(lower(a.employee.fullname), ' ', ''), '-', '') like :q escape '!'
                   or replace(replace(lower(a.employee.username), ' ', ''), '-', '') like :q escape '!')
            order by case when a.status = com.hackathon.asset.entity.AssignmentStatus.RETURN_REQUESTED then 0 else 1 end,
                     coalesce(a.returnRequestedAt, a.assignedAt), a.id
            """)
    List<Long> queueIds(@Param("statuses") Collection<AssignmentStatus> statuses, @Param("overdue") boolean overdue, @Param("today") LocalDate today,
                        @Param("q") String q, Pageable pageable);

    @Query("select a.status, count(a) from Assignment a group by a.status")
    List<Object[]> countsByStatus();

    @Query("select count(a) from Assignment a where a.status in :open and a.dueDate is not null and a.dueDate < :today")
    long countOverdue(@Param("open") Collection<AssignmentStatus> open, @Param("today") LocalDate today);

    @EntityGraph(attributePaths = { "asset", "employee" })
    List<Assignment> findTop5ByStatusOrderByReturnRequestedAtAsc(AssignmentStatus status);

    @Query("select a.id from Assignment a where a.asset.id = :assetId order by a.assignedAt desc, a.id desc")
    List<Long> historyIds(@Param("assetId") Long assetId, Pageable pageable);

    /** An employee's own list: open ones, or the closed ones (newest first). */
    @Query("select a.id from Assignment a where a.employee.username = :username and a.status in :statuses order by a.assignedAt desc, a.id desc")
    List<Long> mineIds(@Param("username") String username, @Param("statuses") Collection<AssignmentStatus> statuses, Pageable pageable);

    @Query("select a.employee.id, count(a) from Assignment a where a.status in :open and a.employee.id in :ids group by a.employee.id")
    List<Object[]> openCounts(@Param("open") Collection<AssignmentStatus> open, @Param("ids") Collection<Long> ids);

    /** The assets an employee holds right now, lowest id first (the order the locks are taken in). */
    @Query("select a.asset.id from Assignment a where a.employee.id = :employeeId and a.status in :open order by a.asset.id")
    List<Long> openAssetIds(@Param("employeeId") Long employeeId, @Param("open") Collection<AssignmentStatus> open);

    @Query("select count(a) from Assignment a where a.employee.id = :employeeId and a.status in :open")
    long countOpen(@Param("employeeId") Long employeeId, @Param("open") Collection<AssignmentStatus> open);
}
