package com.hackathon.complaints;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.event.ApplicationEnvironmentPreparedEvent;
import org.springframework.context.ApplicationListener;

import com.hackathon.complaints.config.RequiredSettings;

@SpringBootApplication
public class ComplaintApplication {

    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(ComplaintApplication.class);
        // Fail at once, naming the missing settings, before any connection to the database is tried.
        app.addListeners((ApplicationListener<ApplicationEnvironmentPreparedEvent>) event -> RequiredSettings.check(event.getEnvironment()));
        app.run(args);
    }
}
