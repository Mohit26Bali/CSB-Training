package com.hackathon.appointment.controller;

import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.hackathon.appointment.dto.BulkSlotBody;
import com.hackathon.appointment.dto.PracticeBodies;
import com.hackathon.appointment.dto.SlotBody;
import com.hackathon.appointment.dto.SlotResponse;
import com.hackathon.appointment.service.AdminService;
import com.hackathon.appointment.service.AppointmentService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/admin/providers")
public class AdminController {

    private final AdminService admin;
    private final AppointmentService service;

    public AdminController(AdminService admin, AppointmentService service) {
        this.admin = admin;
        this.service = service;
    }

    @GetMapping
    public List<PracticeBodies.AdminProvider> providers() {
        return admin.providers();
    }

    @PostMapping
    public ResponseEntity<PracticeBodies.AdminProvider> create(@Valid @RequestBody PracticeBodies.NewProvider body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(admin.create(body));
    }

    @PutMapping("/{id}/enabled")
    public PracticeBodies.AdminProvider enabled(@PathVariable Long id, @Valid @RequestBody PracticeBodies.Enabled body, Authentication authentication) {
        return admin.setEnabled(id, body.enabled(), authentication.getName());
    }

    @GetMapping("/{id}/slots")
    public List<SlotResponse> slots(@PathVariable Long id, @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                    @RequestParam(required = false) Integer days) {
        return service.slotsForAdmin(id, from, days);
    }

    @PostMapping("/{id}/slots")
    public ResponseEntity<SlotResponse> slot(@PathVariable Long id, @Valid @RequestBody SlotBody body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createSlotForAdmin(id, body));
    }

    @PostMapping("/{id}/slots/bulk")
    public ResponseEntity<List<SlotResponse>> bulk(@PathVariable Long id, @Valid @RequestBody BulkSlotBody body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createBulkForAdmin(id, body));
    }

    @DeleteMapping("/{id}/slots/{slotId}")
    public ResponseEntity<Void> close(@PathVariable Long id, @PathVariable Long slotId) {
        service.closeSlotForAdmin(id, slotId);
        return ResponseEntity.noContent().build();
    }
}
