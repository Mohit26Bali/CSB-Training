package com.hackathon.procurement.controller;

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

import com.hackathon.procurement.dto.CancelRequest;
import com.hackathon.procurement.dto.PurchaseResponse;
import com.hackathon.procurement.dto.RequestDetail;
import com.hackathon.procurement.dto.SimilarRequests;
import com.hackathon.procurement.dto.RequestSubmission;
import com.hackathon.procurement.dto.StatusTotal;
import com.hackathon.procurement.entity.RequestStatus;
import com.hackathon.procurement.service.ProcurementService;

import jakarta.validation.Valid;

/** Employee endpoints: an employee only ever creates and sees their own requests. */
@RestController
@RequestMapping("/api/requests")
public class RequestController {

    private final ProcurementService service;

    public RequestController(ProcurementService service) {
        this.service = service;
    }

    @GetMapping("/categories")
    public List<Map<String, String>> categories() {
        return service.categories();
    }

    @PostMapping
    public ResponseEntity<PurchaseResponse> submit(@Valid @RequestBody RequestSubmission body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.submit(authentication.getName(), body));
    }

    @GetMapping("/my")
    public List<PurchaseResponse> mine(@RequestParam(required = false) RequestStatus status,
                                       @RequestParam(required = false) String category,
                                       @RequestParam(required = false) String search,
                                       @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size,
                                       Authentication authentication) {
        return service.myRequests(authentication.getName(), status, category, search, page, size);
    }

    @GetMapping("/similar")
    public SimilarRequests similar(@RequestParam String category, Authentication authentication) {
        return service.similar(authentication.getName(), category);
    }

    @GetMapping("/{id:\\d+}")
    public RequestDetail one(@PathVariable Long id, Authentication authentication) {
        return service.myRequest(id, authentication.getName());
    }

    @PostMapping("/{id:\\d+}/withdraw")
    public PurchaseResponse withdraw(@PathVariable Long id, @Valid @RequestBody(required = false) CancelRequest body,
                                     Authentication authentication) {
        return service.withdraw(id, body == null ? null : body.reason(), authentication.getName());
    }

    @PostMapping("/{id:\\d+}/received")
    public PurchaseResponse received(@PathVariable Long id, Authentication authentication) {
        return service.received(id, authentication.getName());
    }

    @GetMapping("/my/summary")
    public List<StatusTotal> summary(Authentication authentication) {
        return service.mySummary(authentication.getName());
    }
}
