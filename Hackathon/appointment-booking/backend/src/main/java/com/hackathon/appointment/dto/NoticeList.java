package com.hackathon.appointment.dto;

import java.time.LocalDateTime;
import java.util.List;

public record NoticeList(long unread, List<Item> items) {

    public record Item(Long id, String message, Long appointmentId, LocalDateTime createdAt, boolean read) {
    }
}
