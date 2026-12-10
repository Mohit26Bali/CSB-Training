package com.hackathon.helpdesk.repo;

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

import com.hackathon.helpdesk.entity.Category;
import com.hackathon.helpdesk.entity.Priority;
import com.hackathon.helpdesk.entity.Ticket;
import com.hackathon.helpdesk.entity.TicketStatus;

import jakarta.persistence.LockModeType;

public interface TicketRepository extends JpaRepository<Ticket, Long> {

    /** Past the deadline while support still has to act. */
    String OVERDUE = "(t.status in (com.hackathon.helpdesk.entity.TicketStatus.OPEN, com.hackathon.helpdesk.entity.TicketStatus.IN_PROGRESS) and t.dueAt < :now)";

    @EntityGraph(attributePaths = { "requester", "assignee" })
    List<Ticket> findByIdIn(Collection<Long> ids);

    @EntityGraph(attributePaths = { "requester", "assignee" })
    Optional<Ticket> findWithPeopleById(Long id);

    /**
     * The queue, ids first: unfinished tickets with the nearest deadline on top, then finished ones, newest first. q is lower-case and
     * LIKE-escaped with "!"; number is the id inside a reference such as HD-1042 (or -1).
     */
    @Query("select t.id from Ticket t left join t.assignee a where t.status in :statuses"
            + " and (:priority is null or t.priority = :priority)"
            + " and (:unassigned = false or a is null)"
            + " and (:assignee is null or a.username = :assignee)"
            + " and (:overdue = false or " + OVERDUE + ")"
            + " and (:q is null or t.id = :number or lower(t.title) like :q escape '!' or lower(t.description) like :q escape '!'"
            + "      or lower(t.requester.fullname) like :q escape '!')"
            + " order by case when t.status in :active then 0 else 1 end, case when t.status in :active then t.dueAt end asc, t.createdAt desc, t.id desc")
    List<Long> queueIds(@Param("statuses") Collection<TicketStatus> statuses, @Param("active") Collection<TicketStatus> active,
                        @Param("priority") Priority priority, @Param("unassigned") boolean unassigned, @Param("assignee") String assignee,
                        @Param("overdue") boolean overdue, @Param("now") LocalDateTime now, @Param("q") String q, @Param("number") long number,
                        Pageable pageable);

    /** An employee's own, newest first. */
    @Query("select t.id from Ticket t where t.requester.username = :username and t.status in :statuses"
            + " and (:q is null or t.id = :number or lower(t.title) like :q escape '!' or lower(t.description) like :q escape '!')"
            + " order by t.createdAt desc, t.id desc")
    List<Long> mineIds(@Param("username") String username, @Param("statuses") Collection<TicketStatus> statuses, @Param("q") String q,
                       @Param("number") long number, Pageable pageable);

    @Query("select t.id from Ticket t where t.requester.username = :username and t.category = :category and t.status in :active order by t.createdAt desc")
    List<Long> similarIds(@Param("username") String username, @Param("category") Category category, @Param("active") Collection<TicketStatus> active);

    @Query("select t.status, count(t) from Ticket t group by t.status")
    List<Object[]> countsByStatus();

    @Query("select t.category, count(t) from Ticket t group by t.category")
    List<Object[]> countsByCategory();

    @Query("select t.priority, count(t) from Ticket t where t.status in :active group by t.priority")
    List<Object[]> countsByPriority(@Param("active") Collection<TicketStatus> active);

    @Query("select t.assignee.username, count(t) from Ticket t where t.status in :active and t.assignee is not null group by t.assignee.username")
    List<Object[]> activeLoads(@Param("active") Collection<TicketStatus> active);

    @Query("select count(t) from Ticket t where t.status in :active and t.assignee is null")
    long countUnassigned(@Param("active") Collection<TicketStatus> active);

    @Query("select count(t) from Ticket t where " + OVERDUE)
    long countOverdue(@Param("now") LocalDateTime now);

    List<Ticket> findByStatusIn(Collection<TicketStatus> statuses);

    @Query("select t.createdAt, t.resolvedAt from Ticket t where t.resolvedAt is not null")
    List<Object[]> resolutionTimes();

    /** Row lock so two agents, or an agent and the employee, cannot change the same ticket at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Ticket t where t.id = :id")
    Optional<Ticket> findByIdForUpdate(@Param("id") Long id);
}
