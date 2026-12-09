package com.hackathon.maintenance.controller;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.hackathon.maintenance.dto.EventResponse;
import com.hackathon.maintenance.dto.NewRequest;
import com.hackathon.maintenance.dto.NoteBody;
import com.hackathon.maintenance.dto.ReasonBody;
import com.hackathon.maintenance.dto.RequestResponse;
import com.hackathon.maintenance.dto.SimilarResponse;
import com.hackathon.maintenance.entity.RequestStatus;
import com.hackathon.maintenance.service.MaintenanceService;

import jakarta.validation.Valid;

/** Endpoints for everyone signed in; the service decides what each role may do with a request. */
@RestController
@RequestMapping("/api/requests")
public class RequestController {

    private final MaintenanceService service;

    public RequestController(MaintenanceService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<RequestResponse> raise(@Valid @RequestBody NewRequest body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.raise(authentication.getName(), body));
    }

    /** Without page and size every match is returned; with them, a page of 1 to 100. */
    @GetMapping("/my")
    public List<RequestResponse> mine(@RequestParam(required = false) RequestStatus status, @RequestParam(required = false) String search,
                                      @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size,
                                      Authentication authentication) {
        return service.mine(authentication.getName(), status, search, page, size);
    }

    @GetMapping("/similar")
    public SimilarResponse similar(@RequestParam(required = false) String category, @RequestParam(required = false) String location) {
        return service.similar(category, location);
    }

    @GetMapping("/meta")
    public Map<String, Object> meta() {
        return service.meta();
    }

    @GetMapping("/{id}")
    public RequestResponse detail(@PathVariable Long id, Authentication authentication) {
        return service.detail(id, authentication.getName(), isManager(authentication));
    }

    @GetMapping("/{id}/events")
    public List<EventResponse> events(@PathVariable Long id, Authentication authentication) {
        return service.events(id, authentication.getName(), isManager(authentication));
    }

    @PostMapping("/{id}/cancel")
    public RequestResponse cancel(@PathVariable Long id, @Valid @RequestBody(required = false) ReasonBody body, Authentication authentication) {
        return service.cancel(id, authentication.getName(), body == null ? null : body.reason());
    }

    @PostMapping("/{id}/notes")
    public ResponseEntity<RequestResponse> note(@PathVariable Long id, @Valid @RequestBody NoteBody body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.addNote(id, authentication.getName(), body.text()));
    }

    @PostMapping("/{id}/confirm")
    public RequestResponse confirm(@PathVariable Long id, Authentication authentication) {
        return service.confirm(id, authentication.getName());
    }

    @PostMapping("/{id}/reopen")
    public RequestResponse reopen(@PathVariable Long id, @Valid @RequestBody(required = false) ReasonBody body, Authentication authentication) {
        return service.reopen(id, authentication.getName(), body == null ? null : body.reason());
    }

    private boolean isManager(Authentication authentication) {
        return authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_FACILITY_MANAGER"));
    }
}
