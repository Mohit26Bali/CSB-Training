package com.hackathon.maintenance.config;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.maintenance.entity.EventType;
import com.hackathon.maintenance.entity.MaintenanceRequest;
import com.hackathon.maintenance.entity.RequestEvent;
import com.hackathon.maintenance.entity.RequestStatus;
import com.hackathon.maintenance.repo.MaintenanceRequestRepository;
import com.hackathon.maintenance.repo.RequestEventRepository;

/**
 * Runs on every start and only touches what is missing, so it is safe to repeat. Requests from before the history existed get one rebuilt from
 * their timestamps (who did each step is not known, so those lines say "Facility team"), and any request without a due date gets one
 * from its priority.
 */
@Component
@Order(20)
public class EventBackfill implements ApplicationRunner {

    static final String SYSTEM = "SYSTEM";
    static final String TEAM = "Facility team";

    private final MaintenanceRequestRepository requests;
    private final RequestEventRepository events;
    private final Targets targets;
    private final Clock clock;

    public EventBackfill(MaintenanceRequestRepository requests, RequestEventRepository events, Targets targets, Clock clock) {
        this.requests = requests;
        this.events = events;
        this.targets = targets;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (MaintenanceRequest r : requests.findByDueAtIsNull()) {
            r.setDueAt(targets.dueAt(r.getPriority(), r.getCreatedAt()));
        }
        for (MaintenanceRequest r : events.requestsWithoutHistory()) {
            events.saveAll(rebuild(r));
        }
    }

    static List<RequestEvent> rebuild(MaintenanceRequest r) {
        java.util.ArrayList<RequestEvent> list = new java.util.ArrayList<>();
        list.add(new RequestEvent(r, EventType.REPORTED, r.getResident().getFullname(), "RESIDENT", r.getCreatedAt()).status(null, RequestStatus.OPEN));
        String tech = r.getTechnician() == null ? null : r.getTechnician().getName();
        if (r.getAssignedAt() != null && tech != null) {
            list.add(new RequestEvent(r, EventType.ASSIGNED, TEAM, SYSTEM, r.getAssignedAt()).status(RequestStatus.OPEN, RequestStatus.ASSIGNED).technicians(null, tech));
        }
        at(list, r, EventType.STARTED, r.getStartedAt(), RequestStatus.ASSIGNED, RequestStatus.IN_PROGRESS, null);
        at(list, r, EventType.RESOLVED, r.getResolvedAt(), RequestStatus.IN_PROGRESS, RequestStatus.RESOLVED, r.getResolutionNotes());
        if (r.getClosedAt() != null && r.getStatus() == RequestStatus.CLOSED) {
            at(list, r, EventType.CLOSED, r.getClosedAt(), RequestStatus.RESOLVED, RequestStatus.CLOSED, null);
        }
        return list;
    }

    private static void at(List<RequestEvent> list, MaintenanceRequest r, EventType type, LocalDateTime when, RequestStatus from, RequestStatus to, String note) {
        if (when != null) {
            list.add(new RequestEvent(r, type, TEAM, SYSTEM, when).status(from, to).note(note, false));
        }
    }
}
