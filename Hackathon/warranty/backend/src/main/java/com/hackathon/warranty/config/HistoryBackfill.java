package com.hackathon.warranty.config;

import java.util.ArrayList;
import java.util.List;

import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.warranty.entity.Claim;
import com.hackathon.warranty.entity.ClaimEvent;
import com.hackathon.warranty.entity.ClaimStatus;
import com.hackathon.warranty.entity.EventType;
import com.hackathon.warranty.repo.ClaimEventRepository;
import com.hackathon.warranty.repo.ClaimRepository;
import com.hackathon.warranty.repo.UserRepository;

/**
 * Gives claims made before history was kept (and the demo data) a basic one from the dates they already carry. Runs only while the
 * history table is empty. Who started or finished a repair was never stored, so those lines say "Service centre".
 */
@Component
@Order(20)
public class HistoryBackfill implements CommandLineRunner {

    private final ClaimRepository claims;
    private final ClaimEventRepository events;
    private final UserRepository users;

    public HistoryBackfill(ClaimRepository claims, ClaimEventRepository events, UserRepository users) {
        this.claims = claims;
        this.events = events;
        this.users = users;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (events.count() > 0) {
            return;
        }
        List<ClaimEvent> history = new ArrayList<>();
        for (Claim c : claims.findAll()) {
            history.add(new ClaimEvent(c, EventType.FILED, c.getCustomer().getFullname(), false, null, c.getCreatedAt()));
            if (c.getDecidedAt() != null) {
                boolean rejected = c.getStatus() == ClaimStatus.REJECTED;
                String by = users.findByUsername(c.getDecidedBy()).map(u -> u.getFullname()).orElse("Service centre");
                history.add(new ClaimEvent(c, rejected ? EventType.REJECTED : EventType.APPROVED, by, true, c.getRejectionReason(), c.getDecidedAt()));
            }
            if (c.getRepairStartedAt() != null) {
                history.add(new ClaimEvent(c, EventType.REPAIR_STARTED, "Service centre", true, null, c.getRepairStartedAt()));
            }
            if (c.getCompletedAt() != null) {
                history.add(new ClaimEvent(c, EventType.COMPLETED, "Service centre", true, c.getResolutionNote(), c.getCompletedAt()));
            }
        }
        events.saveAll(history);
    }
}
