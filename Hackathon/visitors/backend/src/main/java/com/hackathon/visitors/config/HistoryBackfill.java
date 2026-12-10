package com.hackathon.visitors.config;

import java.util.ArrayList;
import java.util.List;

import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.visitors.entity.EventType;
import com.hackathon.visitors.entity.Visit;
import com.hackathon.visitors.entity.VisitEvent;
import com.hackathon.visitors.repo.UserRepository;
import com.hackathon.visitors.repo.VisitEventRepository;
import com.hackathon.visitors.repo.VisitRepository;

/**
 * Gives visits made before history was kept (and the demo data) a basic one from the times they already carry. Runs only while the history
 * table is empty. When an invitation was cancelled was never stored, so no line is made up for that.
 */
@Component
@Order(20)
public class HistoryBackfill implements CommandLineRunner {

    private final VisitRepository visits;
    private final VisitEventRepository events;
    private final UserRepository users;

    public HistoryBackfill(VisitRepository visits, VisitEventRepository events, UserRepository users) {
        this.visits = visits;
        this.events = events;
        this.users = users;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (events.count() > 0) {
            return;
        }
        List<VisitEvent> history = new ArrayList<>();
        for (Visit v : visits.findAll()) {
            history.add(new VisitEvent(v, EventType.INVITED, v.getHost().getFullname(), null, v.getCreatedAt()));
            if (v.getCheckedInAt() != null) {
                history.add(new VisitEvent(v, EventType.CHECKED_IN, name(v.getCheckedInBy()), null, v.getCheckedInAt()));
            }
            if (v.getCheckedOutAt() != null) {
                history.add(new VisitEvent(v, EventType.CHECKED_OUT, name(v.getCheckedOutBy()), null, v.getCheckedOutAt()));
            }
        }
        events.saveAll(history);
    }

    private String name(String username) {
        return username == null ? "Security" : users.findByUsername(username).map(u -> u.getFullname()).orElse("Security");
    }
}
