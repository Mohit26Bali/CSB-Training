package com.hackathon.appointment.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.hackathon.appointment.dto.NoticeList;
import com.hackathon.appointment.service.NoticeService;

@RestController
@RequestMapping("/api/notices")
public class NoticeController {

    private final NoticeService notices;

    public NoticeController(NoticeService notices) {
        this.notices = notices;
    }

    @GetMapping
    public NoticeList latest(Authentication authentication) {
        return notices.latest(authentication.getName());
    }

    @PostMapping("/read")
    public ResponseEntity<Void> read(Authentication authentication) {
        notices.markRead(authentication.getName());
        return ResponseEntity.noContent().build();
    }
}
