package com.hackathon.referral.controller;

import java.io.IOException;

import jakarta.servlet.http.HttpServletRequest;

import java.util.List;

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

import com.hackathon.referral.dto.ReferralRequest;
import com.hackathon.referral.dto.ReferralDetail;
import com.hackathon.referral.dto.ReferralResponse;
import com.hackathon.referral.dto.StatusCount;
import com.hackathon.referral.dto.WithdrawRequest;
import com.hackathon.referral.entity.ReferralStatus;
import com.hackathon.referral.service.ReferralService;

import jakarta.validation.Valid;

/** Employee endpoints: an employee only ever creates and sees their own referrals. */
@RestController
@RequestMapping("/api/referrals")
public class ReferralController {

    private final ReferralService service;

    public ReferralController(ReferralService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<ReferralResponse> refer(@Valid @RequestBody ReferralRequest body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.refer(authentication.getName(), body));
    }

    @GetMapping("/my")
    public List<ReferralResponse> mine(@RequestParam(required = false) ReferralStatus status, @RequestParam(required = false) String search,
                                       @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size,
                                       Authentication authentication) {
        return service.myReferrals(authentication.getName(), status, search, page, size);
    }

    @GetMapping("/my/summary")
    public List<StatusCount> summary(Authentication authentication) {
        return service.mySummary(authentication.getName());
    }

    @GetMapping("/{id}")
    public ReferralDetail one(@PathVariable Long id, Authentication authentication) {
        return service.myReferral(id, authentication.getName());
    }

    @PostMapping("/{id}/withdraw")
    public ReferralResponse withdraw(@PathVariable Long id, @Valid @RequestBody(required = false) WithdrawRequest body,
                                     Authentication authentication) {
        return service.withdraw(id, body == null ? null : body.reason(), authentication.getName());
    }

    /** The PDF itself is the request body; its content decides whether it is accepted. */
    @PostMapping("/{id}/resume")
    public ReferralResponse upload(@PathVariable Long id, @RequestParam(required = false) String name, HttpServletRequest request,
                                   Authentication authentication) throws IOException {
        byte[] data = request.getInputStream().readNBytes(ReferralService.MAX_RESUME_BYTES + 1);
        return service.uploadResume(id, authentication.getName(), name, data);
    }

    @GetMapping("/{id}/resume")
    public ResponseEntity<byte[]> resume(@PathVariable Long id, Authentication authentication) {
        return Pdf.of(service.myResume(id, authentication.getName()));
    }
}
