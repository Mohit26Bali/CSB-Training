package com.hackathon.complaints.repo;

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

import com.hackathon.complaints.entity.Category;
import com.hackathon.complaints.entity.Complaint;
import com.hackathon.complaints.entity.ComplaintStatus;
import com.hackathon.complaints.entity.Priority;

import jakarta.persistence.LockModeType;

public interface ComplaintRepository extends JpaRepository<Complaint, Long> {

    /** A target has passed while the desk still has to act. */
    String OVERDUE = "(c.status in (com.hackathon.complaints.entity.ComplaintStatus.OPEN, com.hackathon.complaints.entity.ComplaintStatus.IN_PROGRESS)"
            + " and ((c.firstRespondedAt is null and c.responseDueAt < :now) or c.resolutionDueAt < :now))";

    @EntityGraph(attributePaths = { "customer", "assignee" })
    List<Complaint> findByIdIn(Collection<Long> ids);

    @EntityGraph(attributePaths = { "customer", "assignee" })
    Optional<Complaint> findWithPeopleById(Long id);

    /**
     * The queue, ids first. Unfinished complaints come first (most urgent, then longest waiting), then the finished ones, newest first. q is
     * lower-case and LIKE-escaped with "!"; number is the id inside a reference such as CMP-2042 (or -1).
     */
    @Query("select c.id from Complaint c left join c.assignee a where c.status in :statuses"
            + " and (:priority is null or c.priority = :priority)"
            + " and (:category is null or c.category = :category)"
            + " and (:unassigned = false or a is null)"
            + " and (:assignee is null or a.username = :assignee)"
            + " and (:overdue = false or " + OVERDUE + ")"
            + " and (:q is null or c.id = :number or lower(c.subject) like :q escape '!' or lower(c.description) like :q escape '!'"
            + "      or lower(c.customer.fullname) like :q escape '!')"
            + " order by case when c.status in :active then 0 else 1 end,"
            + " case when c.status in :active then (case c.priority when com.hackathon.complaints.entity.Priority.URGENT then 0"
            + "      when com.hackathon.complaints.entity.Priority.HIGH then 1 when com.hackathon.complaints.entity.Priority.MEDIUM then 2 else 3 end) else 0 end,"
            + " case when c.status in :active then c.createdAt end asc, c.createdAt desc, c.id desc")
    List<Long> queueIds(@Param("statuses") Collection<ComplaintStatus> statuses, @Param("active") Collection<ComplaintStatus> active,
                        @Param("priority") Priority priority, @Param("category") Category category, @Param("unassigned") boolean unassigned,
                        @Param("assignee") String assignee, @Param("overdue") boolean overdue, @Param("now") LocalDateTime now,
                        @Param("q") String q, @Param("number") long number, Pageable pageable);

    /** A customer's own, newest first. */
    @Query("select c.id from Complaint c where c.customer.username = :username and c.status in :statuses"
            + " and (:q is null or c.id = :number or lower(c.subject) like :q escape '!' or lower(c.description) like :q escape '!')"
            + " order by c.createdAt desc, c.id desc")
    List<Long> mineIds(@Param("username") String username, @Param("statuses") Collection<ComplaintStatus> statuses, @Param("q") String q,
                       @Param("number") long number, Pageable pageable);

    @Query("select c.id from Complaint c where c.customer.username = :username and c.category = :category and c.status in :active order by c.createdAt desc")
    List<Long> similarIds(@Param("username") String username, @Param("category") Category category, @Param("active") Collection<ComplaintStatus> active);

    @Query("select c.status, count(c) from Complaint c group by c.status")
    List<Object[]> countsByStatus();

    @Query("select c.category, count(c) from Complaint c group by c.category")
    List<Object[]> countsByCategory();

    @Query("select c.priority, count(c) from Complaint c where c.status in :active group by c.priority")
    List<Object[]> countsByPriority(@Param("active") Collection<ComplaintStatus> active);

    @Query("select c.assignee.username, count(c) from Complaint c where c.status in :active and c.assignee is not null group by c.assignee.username")
    List<Object[]> activeLoads(@Param("active") Collection<ComplaintStatus> active);

    @Query("select count(c) from Complaint c where c.status in :active and c.assignee is null")
    long countUnassigned(@Param("active") Collection<ComplaintStatus> active);

    @Query("select count(c) from Complaint c where c.status in :active and c.createdAt <= :before")
    long countOlderThan(@Param("active") Collection<ComplaintStatus> active, @Param("before") LocalDateTime before);

    @Query("select count(c) from Complaint c where " + OVERDUE)
    long countOverdue(@Param("now") LocalDateTime now);

    @Query("select avg(c.rating), count(c.rating) from Complaint c")
    List<Object[]> ratingSummary();

    @Query("select c.createdAt, c.resolvedAt from Complaint c where c.resolvedAt is not null")
    List<Object[]> resolutionTimes();

    @Query("select c.createdAt from Complaint c where c.createdAt >= :since")
    List<LocalDateTime> filedSince(@Param("since") LocalDateTime since);

    @Query("select c from Complaint c where c.responseDueAt is null or c.resolutionDueAt is null")
    List<Complaint> withoutTargets();

    /** Row lock so two agents (or an agent and the customer) cannot change one complaint at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Complaint c where c.id = :id")
    Optional<Complaint> findByIdForUpdate(@Param("id") Long id);
}
