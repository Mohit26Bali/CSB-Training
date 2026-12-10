package com.hackathon.asset.config;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.asset.entity.Asset;
import com.hackathon.asset.entity.AssetEvent;
import com.hackathon.asset.entity.Assignment;
import com.hackathon.asset.entity.AssignmentStatus;
import com.hackathon.asset.entity.EventType;
import com.hackathon.asset.repo.AssetEventRepository;
import com.hackathon.asset.repo.AssetRepository;
import com.hackathon.asset.repo.AssignmentRepository;

/**
 * An asset that has no change log yet (a database from before the log existed, or the demo data) gets one rebuilt from its assignments, so the
 * history is not empty. Edits made before the log existed cannot be recovered. Runs after the demo data, and does nothing the next time.
 */
@Component
@Order(20)
public class EventBackfill implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(EventBackfill.class);

    private final AssetRepository assets;
    private final AssignmentRepository assignments;
    private final AssetEventRepository events;
    private final Clock clock;

    public EventBackfill(AssetRepository assets, AssignmentRepository assignments, AssetEventRepository events, Clock clock) {
        this.assets = assets;
        this.assignments = assignments;
        this.events = events;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Set<Long> logged = new HashSet<>(events.assetIdsWithEvents());
        List<AssetEvent> rebuilt = new ArrayList<>();
        for (Asset asset : assets.findAll()) {
            if (!logged.contains(asset.getId())) {
                rebuild(asset, rebuilt);
            }
        }
        if (!rebuilt.isEmpty()) {
            events.saveAll(rebuilt);
            log.info("Rebuilt {} change log entries from the assignment history", rebuilt.size());
        }
    }

    private void rebuild(Asset asset, List<AssetEvent> out) {
        List<Assignment> history = assignments.findByAssetOrderByAssignedAtDesc(asset);
        LocalDateTime registered = asset.getPurchaseDate() != null ? asset.getPurchaseDate().atTime(9, 0) : LocalDateTime.now(clock);
        for (Assignment a : history) {
            if (a.getAssignedAt().isBefore(registered)) {
                registered = a.getAssignedAt();
            }
        }
        out.add(new AssetEvent(asset, EventType.REGISTERED, "IT desk", "Added to the register", registered));
        for (Assignment a : history) {
            String who = a.getEmployee().getFullname();
            out.add(new AssetEvent(asset, EventType.ASSIGNED, a.getAssignedBy(), "Handed to " + who, a.getAssignedAt()));
            if (a.getReturnRequestedAt() != null) {
                out.add(new AssetEvent(asset, EventType.RETURN_REQUESTED, a.getEmployee().getUsername(), "Return requested", a.getReturnRequestedAt()));
            }
            if (a.getReturnedAt() != null) {
                boolean lost = a.getStatus() == AssignmentStatus.LOST;
                out.add(new AssetEvent(asset, lost ? EventType.LOST : EventType.CHECKED_IN, a.getReceivedBy(),
                        lost ? "Marked as lost while with " + who : "Checked in from " + who, a.getReturnedAt()));
            }
        }
    }
}
