package com.hackathon.appointment.service;

import java.time.Clock;
import java.time.LocalDateTime;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import com.hackathon.appointment.entity.Appointment;
import com.hackathon.appointment.repo.AppointmentRepository;

/** The housekeeping nobody asks for: releasing unanswered requests and erasing old booking notes. */
@Service
@Order(20)
public class MaintenanceService implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(MaintenanceService.class);

    private final AppointmentRepository appointments;
    private final AppointmentService service;
    private final BookingRules rules;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final int retentionDays;

    public MaintenanceService(AppointmentRepository appointments, AppointmentService service, BookingRules rules, TransactionTemplate tx,
                              Clock clock, @Value("${app.privacy.note-retention-days:90}") int retentionDays) {
        this.appointments = appointments;
        this.service = service;
        this.rules = rules;
        this.tx = tx;
        this.clock = clock;
        this.retentionDays = retentionDays;
    }

    /** At startup: give requests made before expiry existed a full period from now, then tidy. */
    @Override
    public void run(String... args) {
        tx.executeWithoutResult(status -> {
            LocalDateTime now = LocalDateTime.now(clock);
            for (Appointment a : appointments.pendingWithoutExpiry()) {
                a.setExpiresAt(rules.expiresAt(now, a.getSlot().getStartTime()));
            }
        });
        eraseOldNotes();
    }

    @Scheduled(fixedDelayString = "${app.maintenance.interval-ms:60000}", initialDelayString = "${app.maintenance.interval-ms:60000}")
    public int expireRequests() {
        int count = 0;
        for (Long id : appointments.expiredIds(LocalDateTime.now(clock))) {
            if (service.expireIfDue(id)) {
                count++;
            }
        }
        return count;
    }

    @Scheduled(cron = "0 30 2 * * *", zone = "${app.timezone}")
    public void eraseOldNotes() {
        if (retentionDays <= 0) {
            return;
        }
        Integer erased = tx.execute(status -> appointments.eraseNotesBefore(LocalDateTime.now(clock).minusDays(retentionDays)));
        if (erased != null && erased > 0) {
            log.info("Erased the booking note of {} appointments older than {} days", erased, retentionDays);
        }
    }
}
