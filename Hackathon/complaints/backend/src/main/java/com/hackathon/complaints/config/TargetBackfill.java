package com.hackathon.complaints.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.complaints.entity.Complaint;
import com.hackathon.complaints.repo.ComplaintRepository;

/** Gives complaints from before targets existed (and the demo data) their due times, counted from when they were filed. */
@Component
@Order(20)
public class TargetBackfill implements ApplicationRunner {

    private final ComplaintRepository complaints;
    private final Targets targets;

    public TargetBackfill(ComplaintRepository complaints, Targets targets) {
        this.complaints = complaints;
        this.targets = targets;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        for (Complaint c : complaints.withoutTargets()) {
            c.setTargets(targets.responseDue(c.getPriority(), c.getCreatedAt()), targets.resolutionDue(c.getPriority(), c.getCreatedAt()));
        }
    }
}
