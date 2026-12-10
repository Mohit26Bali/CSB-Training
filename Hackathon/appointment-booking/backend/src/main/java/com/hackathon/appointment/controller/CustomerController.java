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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.hackathon.appointment.dto.PracticeBodies;
import com.hackathon.appointment.dto.AppointmentRequest;
import com.hackathon.appointment.dto.AppointmentResponse;
import com.hackathon.appointment.dto.ProviderResponse;
import com.hackathon.appointment.dto.ReasonBody;
import com.hackathon.appointment.dto.SlotResponse;
import com.hackathon.appointment.service.AppointmentService;

import jakarta.validation.Valid;

/** Customer endpoints (browsing providers and slots is open to any signed-in user): find a slot, book, follow and cancel. */
@RestController
@RequestMapping("/api")
public class CustomerController {

    private final AppointmentService service;

    public CustomerController(AppointmentService service) {
        this.service = service;
    }

    @GetMapping("/providers")
    public List<ProviderResponse> providers(@RequestParam(required = false) String search) {
        return service.providers(search);
    }

    @GetMapping("/providers/{id}/slots")
    public List<SlotResponse> slots(@PathVariable Long id, @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                    @RequestParam(required = false) Integer days) {
        return service.providerSlots(id, from, days);
    }

    /** Book a slot: 201 Created, or 200 OK with the existing appointment when the customer already holds that slot (a retry or a double click). */
    @PostMapping("/appointments")
    public ResponseEntity<AppointmentResponse> book(@Valid @RequestBody AppointmentRequest body, Authentication authentication) {
        AppointmentService.Booking booking = service.bookOrFind(authentication.getName(), body);
        return ResponseEntity.status(booking.created() ? HttpStatus.CREATED : HttpStatus.OK).body(booking.appointment());
    }

    /** scope: upcoming, previous or all. page (from 0) and size (1 to 100) are optional and need upcoming or previous. */
    @GetMapping("/appointments/my")
    public List<AppointmentResponse> mine(@RequestParam(required = false) String scope, @RequestParam(required = false) Integer page,
                                          @RequestParam(required = false) Integer size, Authentication authentication) {
        return service.mine(authentication.getName(), scope, page, size);
    }

    /** Cancel up to the notice period before the start. The reason travels in the body, so it does not end up in access logs. */
    @PostMapping("/appointments/{id}/cancel")
    public AppointmentResponse cancelWithReason(@PathVariable Long id, @Valid @RequestBody(required = false) ReasonBody body, Authentication authentication) {
        return service.cancelOwn(authentication.getName(), id, body == null ? null : body.reason());
    }

    @PostMapping("/appointments/{id}/reschedule")
    public AppointmentResponse reschedule(@PathVariable Long id, @Valid @RequestBody PracticeBodies.Reschedule body, Authentication authentication) {
        return service.rescheduleOwn(authentication.getName(), id, body.slotId());
    }

    /** Agrees to a new time the provider proposed. */
    @PostMapping("/appointments/{id}/accept")
    public AppointmentResponse accept(@PathVariable Long id, Authentication authentication) {
        return service.accept(authentication.getName(), id);
    }

    /** The original form, kept so existing clients keep working: the reason is a query parameter. Prefer POST /appointments/{id}/cancel. */
    @DeleteMapping("/appointments/{id}")
    public AppointmentResponse cancel(@PathVariable Long id, @RequestParam(required = false) String reason, Authentication authentication) {
        return service.cancelOwn(authentication.getName(), id, reason);
    }
}
