package com.hackathon.event.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.hackathon.event.dto.EventDashboard;
import com.hackathon.event.dto.EventRequest;
import com.hackathon.event.dto.EventResponse;
import com.hackathon.event.dto.ReasonBody;
import com.hackathon.event.dto.RegistrationResponse;
import com.hackathon.event.dto.RemoveBody;
import com.hackathon.event.entity.EventStatus;
import com.hackathon.event.service.EventService;
import com.hackathon.event.service.RegistrationService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final EventService events;
    private final RegistrationService registrations;

    public AdminController(EventService events, RegistrationService registrations) {
        this.events = events;
        this.registrations = registrations;
    }

    @GetMapping("/events")
    public List<EventResponse> list(@RequestParam(required = false) EventStatus status, @RequestParam(required = false) String search,
                                    @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return events.listAll(status, search, page, size);
    }

    @GetMapping("/events/{id}")
    public EventResponse one(@PathVariable Long id) {
        return events.get(id);
    }

    @PostMapping("/events")
    public ResponseEntity<EventResponse> create(@Valid @RequestBody EventRequest body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(events.create(body, authentication.getName()));
    }

    @PutMapping("/events/{id}")
    public EventResponse update(@PathVariable Long id, @Valid @RequestBody EventRequest body) {
        return events.update(id, body);
    }

    @PutMapping("/events/{id}/publish")
    public EventResponse publish(@PathVariable Long id) {
        return events.publish(id);
    }

    @PutMapping("/events/{id}/cancel")
    public EventResponse cancel(@PathVariable Long id) {
        return events.cancel(id);
    }

    /** Same as the PUT above, and it can carry the reason the registered employees will see. */
    @PostMapping("/events/{id}/cancel")
    public EventResponse cancelWithReason(@PathVariable Long id, @Valid @RequestBody(required = false) ReasonBody body, Authentication authentication) {
        return events.cancel(id, authentication.getName(), body == null ? null : body.reason());
    }

    @GetMapping("/events/{id}/participants")
    public List<RegistrationResponse> participants(@PathVariable Long id, @RequestParam(required = false) String search,
                                                   @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return events.participants(id, search, page, size);
    }

    /** Removes one participant; the reason is required and the person sees it. */
    @PostMapping("/registrations/{id}/remove")
    public RegistrationResponse remove(@PathVariable Long id, @Valid @RequestBody RemoveBody body, Authentication authentication) {
        return registrations.remove(id, authentication.getName(), body.reason());
    }

    @GetMapping("/dashboard")
    public EventDashboard dashboard() {
        return events.dashboard();
    }
}
