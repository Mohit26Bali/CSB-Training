package com.hackathon.enrollment.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import com.hackathon.enrollment.dto.CompletionRequest;
import com.hackathon.enrollment.dto.DirectEnrollmentRequest;
import com.hackathon.enrollment.dto.HistoryEntry;
import com.hackathon.enrollment.dto.ReasonRequest;
import jakarta.validation.Valid;

import java.util.List;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.hackathon.enrollment.dto.EnrollmentResponse;
import com.hackathon.enrollment.entity.EnrollmentStatus;
import com.hackathon.enrollment.service.EnrollmentService;

@RestController
@RequestMapping("/api/admin/enrollments")
public class AdminEnrollmentController {

    private final EnrollmentService enrollmentService;

    public AdminEnrollmentController(EnrollmentService enrollmentService) {
        this.enrollmentService = enrollmentService;
    }

    @GetMapping
    public List<EnrollmentResponse> getEnrollments(@RequestParam(required = false) EnrollmentStatus status,
                                                   @RequestParam(required = false) Long courseId,
                                                   @RequestParam(required = false) String search,
                                                   @RequestParam(required = false) Integer page,
                                                   @RequestParam(required = false) Integer size) {
        return enrollmentService.getAllEnrollments(status, courseId, search, page, size);
    }

    @PostMapping
    public ResponseEntity<EnrollmentResponse> enroll(@Valid @RequestBody DirectEnrollmentRequest request, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(enrollmentService.enroll(request.courseId(), request.username(), authentication.getName()));
    }

    @PutMapping("/{id}/approve")
    public EnrollmentResponse approve(@PathVariable Long id, Authentication authentication) {
        return enrollmentService.approve(id, authentication.getName());
    }

    @PutMapping("/{id}/reject")
    public EnrollmentResponse reject(@PathVariable Long id, @Valid @RequestBody ReasonRequest request, Authentication authentication) {
        return enrollmentService.reject(id, authentication.getName(), request.reason());
    }

    @PutMapping("/{id}/remove")
    public EnrollmentResponse remove(@PathVariable Long id, @Valid @RequestBody ReasonRequest request, Authentication authentication) {
        return enrollmentService.remove(id, authentication.getName(), request.reason());
    }

    @PutMapping("/{id}/completion")
    public EnrollmentResponse completion(@PathVariable Long id, @Valid @RequestBody CompletionRequest request, Authentication authentication) {
        return enrollmentService.complete(id, request.completed(), authentication.getName());
    }

    @GetMapping("/{id}/history")
    public List<HistoryEntry> history(@PathVariable Long id, Authentication authentication) {
        return enrollmentService.history(id, authentication.getName(), true);
    }
}
