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

import com.hackathon.appointment.dto.PracticeBodies;
import com.hackathon.appointment.service.ScheduleService;
import com.hackathon.appointment.dto.AppointmentResponse;
import com.hackathon.appointment.dto.BulkSlotBody;
import com.hackathon.appointment.dto.ProfileBody;
import com.hackathon.appointment.dto.ProviderDashboard;
import com.hackathon.appointment.dto.ProviderResponse;
import com.hackathon.appointment.dto.ReasonBody;
import com.hackathon.appointment.dto.SlotBody;
import com.hackathon.appointment.dto.SlotResponse;
import com.hackathon.appointment.entity.AppointmentStatus;
import com.hackathon.appointment.service.AppointmentService;

import jakarta.validation.Valid;

/** Provider endpoints: own slots (single and in bulk), the appointments on them, the profile and the dashboard. */
@RestController
@RequestMapping("/api/provider")
public class ProviderController {

    private final AppointmentService service;
    private final ScheduleService schedule;

    public ProviderController(AppointmentService service, ScheduleService schedule) {
        this.schedule = schedule;
        this.service = service;
    }

    @GetMapping("/slots")
    public List<SlotResponse> slots(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                    @RequestParam(required = false) Integer days, Authentication authentication) {
        return service.mySlots(authentication.getName(), from, days);
    }

    @PostMapping("/slots")
    public ResponseEntity<SlotResponse> create(@Valid @RequestBody SlotBody body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createSlot(authentication.getName(), body));
    }

    @PostMapping("/slots/bulk")
    public ResponseEntity<List<SlotResponse>> bulk(@Valid @RequestBody BulkSlotBody body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createBulk(authentication.getName(), body));
    }

    @DeleteMapping("/slots/{id}")
    public ResponseEntity<Void> close(@PathVariable Long id, Authentication authentication) {
        service.closeSlot(authentication.getName(), id);
        return ResponseEntity.noContent().build();
    }

    /** Pending first, then by time. page (from 0) and size (1 to 100) are optional; without them every match is returned, as before. */
    @GetMapping("/appointments")
    public List<AppointmentResponse> appointments(@RequestParam(required = false) AppointmentStatus status,
                                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                                  @RequestParam(required = false) String search, @RequestParam(required = false) Integer page,
                                                  @RequestParam(required = false) Integer size, Authentication authentication) {
        return service.appointments(authentication.getName(), status, date, search, page, size);
    }

    @PutMapping("/appointments/{id}/confirm")
    public AppointmentResponse confirm(@PathVariable Long id, Authentication authentication) {
        return service.confirm(authentication.getName(), id);
    }

    @PutMapping("/appointments/{id}/cancel")
    public AppointmentResponse cancel(@PathVariable Long id, @Valid @RequestBody ReasonBody body, Authentication authentication) {
        return service.cancelAsProvider(authentication.getName(), id, body.reason());
    }

    @GetMapping("/profile")
    public ProviderResponse profile(Authentication authentication) {
        return service.profile(authentication.getName());
    }

    @PutMapping("/profile")
    public ProviderResponse updateProfile(@Valid @RequestBody ProfileBody body, Authentication authentication) {
        return service.updateProfile(authentication.getName(), body);
    }

    @GetMapping("/dashboard")
    public ProviderDashboard dashboard(Authentication authentication) {
        return service.dashboard(authentication.getName());
    }

    @PutMapping("/appointments/{id}/reschedule")
    public AppointmentResponse reschedule(@PathVariable Long id, @Valid @RequestBody PracticeBodies.Reschedule body, Authentication authentication) {
        return service.rescheduleAsProvider(authentication.getName(), id, body.slotId());
    }

    @PutMapping("/appointments/{id}/outcome")
    public AppointmentResponse outcome(@PathVariable Long id, @Valid @RequestBody PracticeBodies.Outcome body, Authentication authentication) {
        return service.recordOutcome(authentication.getName(), id, body.outcome());
    }

    @GetMapping("/hours")
    public List<PracticeBodies.Hour> hours(Authentication authentication) {
        return schedule.hours(authentication.getName());
    }

    @PutMapping("/hours")
    public List<PracticeBodies.Hour> saveHours(@Valid @RequestBody PracticeBodies.Hours body, Authentication authentication) {
        return schedule.saveHours(authentication.getName(), body.hours());
    }

    @PostMapping("/hours/generate")
    public PracticeBodies.Generated generate(@Valid @RequestBody PracticeBodies.Generate body, Authentication authentication) {
        return schedule.generate(authentication.getName(), body.weeks());
    }

    @GetMapping("/blocked")
    public List<PracticeBodies.Blocked> blocked(Authentication authentication) {
        return schedule.blocked(authentication.getName());
    }

    @PostMapping("/blocked")
    public ResponseEntity<PracticeBodies.Blocked> block(@Valid @RequestBody PracticeBodies.Block body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(schedule.block(authentication.getName(), body));
    }

    @DeleteMapping("/blocked/{id}")
    public ResponseEntity<Void> unblock(@PathVariable Long id, Authentication authentication) {
        schedule.unblock(authentication.getName(), id);
        return ResponseEntity.noContent().build();
    }
}
