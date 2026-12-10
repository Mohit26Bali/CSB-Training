package com.hackathon.warranty.controller;

import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import com.hackathon.warranty.dto.ClaimActions;
import com.hackathon.warranty.dto.ClaimDetail;
import com.hackathon.warranty.service.ProductService;
import java.util.List;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.hackathon.warranty.dto.ClaimResponse;
import com.hackathon.warranty.dto.CompleteRequest;
import com.hackathon.warranty.dto.RejectRequest;
import com.hackathon.warranty.dto.StatusCount;
import com.hackathon.warranty.entity.ClaimStatus;
import com.hackathon.warranty.service.ClaimService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/agent")
public class AgentController {

    private final ClaimService service;
    private final ProductService products;

    public AgentController(ClaimService service, ProductService products) {
        this.products = products;
        this.service = service;
    }

    @GetMapping("/claims")
    public List<ClaimResponse> list(@RequestParam(required = false) ClaimStatus status,
                                    @RequestParam(required = false) String priority,
                                    @RequestParam(required = false) String search,
                                    @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.list(status, priority, search, page, size);
    }

    @GetMapping("/claims/{id}")
    public ClaimDetail one(@PathVariable Long id) {
        return service.anyClaim(id);
    }

    @PutMapping("/claims/{id}/request-info")
    public ClaimResponse requestInfo(@PathVariable Long id, @Valid @RequestBody ClaimActions.Message body) {
        return service.requestInfo(id, body.text());
    }

    @PostMapping("/claims/{id}/messages")
    public ClaimResponse message(@PathVariable Long id, @Valid @RequestBody ClaimActions.Message body) {
        return service.agentMessage(id, body.text());
    }

    @PutMapping("/claims/{id}/priority")
    public ClaimResponse priority(@PathVariable Long id, @RequestBody ClaimActions.Priority body) {
        return service.changePriority(id, body.priority());
    }

    @PutMapping("/claims/{id}/warranty")
    public ClaimResponse warranty(@PathVariable Long id, @Valid @RequestBody ClaimActions.Warranty body) {
        return service.correctWarranty(id, body);
    }

    @GetMapping("/products")
    public Map<String, Object> bySerial(@RequestParam String serial) {
        return products.bySerial(serial);
    }

    @DeleteMapping("/products/{id}")
    public ResponseEntity<Void> release(@PathVariable Long id) {
        products.release(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/products/{id}/receipt")
    public ResponseEntity<byte[]> receipt(@PathVariable Long id) {
        return Files.of(products.anyReceipt(id));
    }

    @GetMapping("/summary")
    public List<StatusCount> summary() {
        return service.summary();
    }

    @PutMapping("/claims/{id}/approve")
    public ClaimResponse approve(@PathVariable Long id, Authentication authentication) {
        return service.approve(id, authentication.getName());
    }

    @PutMapping("/claims/{id}/reject")
    public ClaimResponse reject(@PathVariable Long id, @Valid @RequestBody RejectRequest body, Authentication authentication) {
        return service.reject(id, authentication.getName(), body.reason());
    }

    @PutMapping("/claims/{id}/start-repair")
    public ClaimResponse startRepair(@PathVariable Long id) {
        return service.startRepair(id);
    }

    @PutMapping("/claims/{id}/complete")
    public ClaimResponse complete(@PathVariable Long id, @Valid @RequestBody(required = false) CompleteRequest body) {
        return service.complete(id, body == null ? null : body.outcome(), body == null ? null : body.resolutionNote());
    }
}
