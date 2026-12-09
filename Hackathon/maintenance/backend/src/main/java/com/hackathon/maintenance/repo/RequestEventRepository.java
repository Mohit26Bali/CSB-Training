package com.hackathon.maintenance.repo;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import com.hackathon.maintenance.entity.MaintenanceRequest;
import com.hackathon.maintenance.entity.RequestEvent;

public interface RequestEventRepository extends JpaRepository<RequestEvent, Long> {

    List<RequestEvent> findByRequestIdOrderByAtAscIdAsc(Long requestId);

    /** Requests with no history yet (those from before the history existed), for the one-time rebuild. */
    @Query("select r from MaintenanceRequest r join fetch r.resident left join fetch r.technician "
            + "where not exists (select 1 from RequestEvent e where e.request = r)")
    List<MaintenanceRequest> requestsWithoutHistory();
}
