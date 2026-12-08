package com.hackathon.scholarship.config;

import java.util.List;

import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.scholarship.entity.Application;
import com.hackathon.scholarship.entity.ApplicationStatus;
import com.hackathon.scholarship.repo.ApplicationRepository;

/**
 * Applications approved before the award was recorded get the scholarship's current amount, once, so that from here on a change to the
 * amount does not rewrite what they were promised. Does nothing when every approval already has its amount.
 */
@Component
public class AwardBackfill implements CommandLineRunner {

    private final ApplicationRepository applications;

    public AwardBackfill(ApplicationRepository applications) {
        this.applications = applications;
    }

    @Override
    @Transactional
    public void run(String... args) {
        List<Application> missing = applications.findByStatusAndAwardedAmountIsNull(ApplicationStatus.APPROVED);
        missing.forEach(a -> a.setAwardedAmount(a.getProgram().getAmount()));
    }
}
