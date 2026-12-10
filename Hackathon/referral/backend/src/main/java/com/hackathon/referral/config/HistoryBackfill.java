package com.hackathon.referral.config;

import java.util.ArrayList;
import java.util.List;

import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.referral.entity.Referral;
import com.hackathon.referral.entity.ReferralEvent;
import com.hackathon.referral.entity.ReferralStatus;
import com.hackathon.referral.repo.ReferralEventRepository;
import com.hackathon.referral.repo.ReferralRepository;
import com.hackathon.referral.repo.UserRepository;

/**
 * Gives referrals made before history was kept (and the demo data) a basic one: when they were made, and where they stand now with the last
 * note. Earlier stages were never stored. Runs only while the history table is empty.
 */
@Component
@Order(20)
public class HistoryBackfill implements CommandLineRunner {

    private final ReferralRepository referrals;
    private final ReferralEventRepository events;
    private final UserRepository users;

    public HistoryBackfill(ReferralRepository referrals, ReferralEventRepository events, UserRepository users) {
        this.referrals = referrals;
        this.events = events;
        this.users = users;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (events.count() > 0) {
            return;
        }
        List<ReferralEvent> history = new ArrayList<>();
        for (Referral r : referrals.findAll()) {
            history.add(new ReferralEvent(r, ReferralStatus.SUBMITTED, r.getReferrer().getFullname(), null, null, r.getSubmittedAt()));
            if (r.getStatus() != ReferralStatus.SUBMITTED && r.getUpdatedAt() != null) {
                String by = users.findByUsername(r.getUpdatedBy()).map(u -> u.getFullname()).orElse("Recruiter");
                history.add(new ReferralEvent(r, r.getStatus(), by, r.getStatusNote(), null, r.getUpdatedAt()));
            }
        }
        events.saveAll(history);
    }
}
