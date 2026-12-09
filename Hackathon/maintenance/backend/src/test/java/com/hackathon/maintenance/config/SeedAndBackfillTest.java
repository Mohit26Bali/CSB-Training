package com.hackathon.maintenance.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.maintenance.entity.EventType;
import com.hackathon.maintenance.entity.MaintenanceRequest;
import com.hackathon.maintenance.entity.RequestEvent;
import com.hackathon.maintenance.entity.RequestStatus;
import com.hackathon.maintenance.repo.MaintenanceRequestRepository;
import com.hackathon.maintenance.repo.RequestEventRepository;

/** Boots the app with the demo data on (its own in-memory database) and checks what the seed and the history rebuild produce. */
@SpringBootTest(properties = { "app.seed.enabled=true", "spring.datasource.url=jdbc:h2:mem:seedtest;DB_CLOSE_DELAY=-1" })
@ActiveProfiles("test")
class SeedAndBackfillTest {

    private static final List<RequestStatus> ACTIVE = List.of(RequestStatus.OPEN, RequestStatus.ASSIGNED, RequestStatus.IN_PROGRESS);

    @Autowired MaintenanceRequestRepository requests;
    @Autowired RequestEventRepository events;
    @Autowired DataInitializer seed;
    @Autowired EventBackfill backfill;
    @Autowired Clock clock;

    @Test
    void theDemoDataCoversEveryStateIncludingCancelledAndALinkedDuplicate() {
        List<MaintenanceRequest> all = requests.findAllByOrderByCreatedAtDesc();
        assertEquals(42, all.size());
        Map<RequestStatus, Long> byStatus = all.stream().collect(Collectors.groupingBy(MaintenanceRequest::getStatus, Collectors.counting()));
        assertEquals(7L, byStatus.get(RequestStatus.OPEN));
        assertEquals(6L, byStatus.get(RequestStatus.ASSIGNED));
        assertEquals(7L, byStatus.get(RequestStatus.IN_PROGRESS));
        assertEquals(6L, byStatus.get(RequestStatus.RESOLVED));
        assertEquals(15L, byStatus.get(RequestStatus.CLOSED), "14 closed plus the duplicate the manager linked");
        assertEquals(1L, byStatus.get(RequestStatus.CANCELLED));

        Set<RequestStatus> aaravSees = all.stream().filter(r -> r.getResident().getUsername().equals("aarav.sharma")).map(MaintenanceRequest::getStatus)
                .collect(Collectors.toSet());
        assertEquals(Set.of(RequestStatus.values()).size(), aaravSees.size(), "aarav.sharma has a request in every state, including cancelled");

        MaintenanceRequest duplicate = all.stream().filter(r -> r.getDuplicateOfId() != null).findFirst().orElseThrow();
        MaintenanceRequest original = requests.findById(duplicate.getDuplicateOfId()).orElseThrow();
        assertEquals(RequestStatus.CLOSED, duplicate.getStatus());
        assertEquals(2, original.getReports());
        assertTrue(original.getStatus().isActive());
    }

    @Test
    void everyRequestHasADueDateAndAHistory() {
        for (MaintenanceRequest r : requests.findAllByOrderByCreatedAtDesc()) {
            assertNotNull(r.getDueAt(), "due date for " + r.getId());
            List<RequestEvent> history = events.findByRequestIdOrderByAtAscIdAsc(r.getId());
            assertTrue(history.size() >= 1, "history for " + r.getId());
            assertEquals(EventType.REPORTED, history.get(0).getType());
        }
    }

    @Test
    void aClosedRequestsRebuiltHistoryTellsTheWholeStory() {
        MaintenanceRequest closed = requests.findAllByOrderByCreatedAtDesc().stream()
                .filter(r -> r.getStatus() == RequestStatus.CLOSED && r.getDuplicateOfId() == null).findFirst().orElseThrow();
        List<EventType> types = events.findByRequestIdOrderByAtAscIdAsc(closed.getId()).stream().map(RequestEvent::getType).toList();
        assertEquals(List.of(EventType.REPORTED, EventType.ASSIGNED, EventType.STARTED, EventType.RESOLVED, EventType.CLOSED), types);
    }

    @Test
    void theDemoDataIncludesOverdueEmergenciesAndAgeingOpenRequests() {
        LocalDateTime now = LocalDateTime.now(clock);
        assertTrue(requests.countOverdue(ACTIVE, now) >= 2, "several seeded requests are past their target");
        assertTrue(requests.countCreatedBefore(ACTIVE, now.minusDays(5)) >= 1, "at least one stale request");
    }

    @Test
    void runningTheSeedAndTheRebuildAgainChangesNothing() throws Exception {
        long requestCount = requests.count();
        long eventCount = events.count();
        seed.run();
        backfill.run(new DefaultApplicationArguments());
        assertEquals(requestCount, requests.count());
        assertEquals(eventCount, events.count());
    }
}
