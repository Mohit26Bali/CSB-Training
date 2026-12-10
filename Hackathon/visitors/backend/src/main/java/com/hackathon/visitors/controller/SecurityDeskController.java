package com.hackathon.visitors.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import com.hackathon.visitors.dto.GateRequests;
import com.hackathon.visitors.dto.HostOption;
import com.hackathon.visitors.dto.VisitDetail;
import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.hackathon.visitors.dto.DailyStats;
import com.hackathon.visitors.dto.VisitResponse;
import com.hackathon.visitors.entity.VisitStatus;
import com.hackathon.visitors.service.VisitService;

@RestController
@RequestMapping("/api/security")
public class SecurityDeskController {

    private final VisitService service;

    public SecurityDeskController(VisitService service) {
        this.service = service;
    }

    @GetMapping("/visitors")
    public List<VisitResponse> gateList(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                        @RequestParam(required = false) VisitStatus status, @RequestParam(required = false) String search,
                                        @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.gateList(date, status, search, page, size);
    }

    @PostMapping("/visitors")
    public ResponseEntity<VisitResponse> walkIn(@Valid @RequestBody GateRequests.WalkIn body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.walkIn(body, authentication.getName()));
    }

    @GetMapping("/visitors/{id}")
    public VisitDetail one(@PathVariable Long id) {
        return service.anyVisit(id);
    }

    @GetMapping("/overstays")
    public List<VisitResponse> overstays() {
        return service.overstays();
    }

    @GetMapping("/hosts")
    public List<HostOption> hosts(@RequestParam(required = false) String search) {
        return service.hosts(search);
    }

    @GetMapping("/pass/{code}")
    public VisitResponse byPass(@PathVariable String code) {
        return service.byPass(code);
    }

    @PutMapping("/visitors/{id}/check-in")
    public VisitResponse checkIn(@PathVariable Long id, @Valid @RequestBody(required = false) GateRequests.CheckIn body,
                                 Authentication authentication) {
        return service.checkIn(id, authentication.getName(), body == null ? null : body.idType(), body == null ? null : body.idLast4());
    }

    @PutMapping("/visitors/{id}/check-out")
    public VisitResponse checkOut(@PathVariable Long id, @Valid @RequestBody(required = false) GateRequests.CheckOut body,
                                  Authentication authentication) {
        return service.checkOut(id, authentication.getName(), body == null ? null : body.note());
    }

    @PutMapping("/visitors/{id}/refuse")
    public VisitResponse refuse(@PathVariable Long id, @Valid @RequestBody GateRequests.Refuse body) {
        return service.refuse(id, body.reason());
    }

    @PutMapping("/visitors/{id}/undo-check-in")
    public VisitResponse undoCheckIn(@PathVariable Long id) {
        return service.undoCheckIn(id);
    }

    @GetMapping("/stats")
    public DailyStats stats() {
        return service.stats();
    }
}
