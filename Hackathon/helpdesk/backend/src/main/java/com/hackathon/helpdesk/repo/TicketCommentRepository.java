package com.hackathon.helpdesk.repo;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.helpdesk.entity.Ticket;
import com.hackathon.helpdesk.entity.TicketComment;

public interface TicketCommentRepository extends JpaRepository<TicketComment, Long> {

    @EntityGraph(attributePaths = { "author" })
    List<TicketComment> findByTicketOrderByCreatedAtAsc(Ticket ticket);

    /** How many comments each of these tickets has; internal notes are counted only when asked. */
    @Query("select c.ticket.id, count(c) from TicketComment c where c.ticket.id in :ids and (:internal = true or c.internalNote = false) group by c.ticket.id")
    List<Object[]> countsFor(@Param("ids") Collection<Long> ids, @Param("internal") boolean internal);
}
