package com.hackathon.procurement.config;

import java.util.ArrayList;
import java.util.List;

import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.procurement.entity.EventType;
import com.hackathon.procurement.entity.PurchaseRequest;
import com.hackathon.procurement.entity.RequestEvent;
import com.hackathon.procurement.entity.RequestStatus;
import com.hackathon.procurement.repo.PurchaseRequestRepository;
import com.hackathon.procurement.repo.RequestEventRepository;
import com.hackathon.procurement.repo.UserRepository;

/**
 * Gives requests made before history was kept (and the demo data) a basic one from the dates they already carry. Runs only while the
 * history table is empty. Who ordered or delivered was never stored, so those lines say "Procurement".
 */
@Component
@Order(20)
public class HistoryBackfill implements CommandLineRunner {

    private final PurchaseRequestRepository requests;
    private final RequestEventRepository events;
    private final UserRepository users;

    public HistoryBackfill(PurchaseRequestRepository requests, RequestEventRepository events, UserRepository users) {
        this.requests = requests;
        this.events = events;
        this.users = users;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (events.count() > 0) {
            return;
        }
        List<RequestEvent> history = new ArrayList<>();
        for (PurchaseRequest r : requests.findAll()) {
            history.add(new RequestEvent(r, EventType.SUBMITTED, r.getEmployee().getFullname(), null, r.getSubmittedAt()));
            if (r.getDecidedAt() != null) {
                boolean rejected = r.getStatus() == RequestStatus.REJECTED;
                String by = users.findByUsername(r.getDecidedBy()).map(u -> u.getFullname()).orElse("Procurement");
                history.add(new RequestEvent(r, rejected ? EventType.REJECTED : EventType.APPROVED, by, r.getRejectionReason(), r.getDecidedAt()));
            }
            if (r.getOrderedAt() != null) {
                String note = r.getOrderReference() == null ? null : "Order " + r.getOrderReference();
                history.add(new RequestEvent(r, EventType.ORDERED, "Procurement", note, r.getOrderedAt()));
            }
            if (r.getDeliveredAt() != null) {
                history.add(new RequestEvent(r, EventType.DELIVERED, "Procurement", null, r.getDeliveredAt()));
            }
        }
        events.saveAll(history);
    }
}
