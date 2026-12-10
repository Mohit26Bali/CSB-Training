package com.hackathon.helpdesk.repo;

import java.util.List;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.helpdesk.entity.Ticket;
import com.hackathon.helpdesk.entity.TicketEvent;

public interface TicketEventRepository extends JpaRepository<TicketEvent, Long> {

    @EntityGraph(attributePaths = { "actor" })
    List<TicketEvent> findByTicketOrderByHappenedAtAscIdAsc(Ticket ticket);
}
