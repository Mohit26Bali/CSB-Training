package com.hackathon.referral;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.event.ApplicationEnvironmentPreparedEvent;
import org.springframework.context.ApplicationListener;

import com.hackathon.referral.config.RequiredSettings;

@SpringBootApplication
public class ReferralApplication {

    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(ReferralApplication.class);
        // Fail at once, naming the missing settings, before any connection to the database is tried.
        app.addListeners((ApplicationListener<ApplicationEnvironmentPreparedEvent>) event -> RequiredSettings.check(event.getEnvironment()));
        app.run(args);
    }
}
