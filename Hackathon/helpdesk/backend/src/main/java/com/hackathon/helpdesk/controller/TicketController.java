package com.hackathon.helpdesk.controller;

import java.io.IOException;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import com.hackathon.helpdesk.dto.FileContent;
import com.hackathon.helpdesk.dto.ReasonRequest;
import com.hackathon.helpdesk.dto.SimilarResponse;
import jakarta.servlet.http.HttpServletRequest;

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

import com.hackathon.helpdesk.dto.CommentRequest;
import com.hackathon.helpdesk.dto.CommentResponse;
import com.hackathon.helpdesk.dto.TicketDetail;
import com.hackathon.helpdesk.dto.TicketRequest;
import com.hackathon.helpdesk.dto.TicketResponse;
import com.hackathon.helpdesk.entity.TicketStatus;
import com.hackathon.helpdesk.service.TicketService;

import jakarta.validation.Valid;

/** Endpoints for everyone signed in; the service decides what each role may do with a ticket. */
@RestController
@RequestMapping("/api/tickets")
public class TicketController {

    private final TicketService service;

    public TicketController(TicketService service) {
        this.service = service;
    }

    static boolean isAgent(Authentication authentication) {
        return authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_SUPPORT_AGENT"));
    }

    @PostMapping
    public ResponseEntity<TicketResponse> create(@Valid @RequestBody TicketRequest body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(authentication.getName(), body));
    }

    @GetMapping("/my")
    public List<TicketResponse> mine(@RequestParam(required = false) TicketStatus status, @RequestParam(required = false) String search,
                                     @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size,
                                     Authentication authentication) {
        return service.mine(authentication.getName(), status, search, page, size);
    }

    @GetMapping("/similar")
    public SimilarResponse similar(@RequestParam String category, Authentication authentication) {
        return service.similar(authentication.getName(), category);
    }

    @GetMapping("/meta")
    public Map<String, Object> meta() {
        return service.meta();
    }

    @GetMapping("/{id}")
    public TicketDetail detail(@PathVariable Long id, Authentication authentication) {
        return service.detail(id, authentication.getName(), isAgent(authentication));
    }

    @PostMapping("/{id}/comments")
    public ResponseEntity<CommentResponse> comment(@PathVariable Long id, @Valid @RequestBody CommentRequest body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.comment(id, authentication.getName(), isAgent(authentication), body.body(), Boolean.TRUE.equals(body.internal())));
    }

    @PostMapping("/{id}/cancel")
    public TicketResponse cancel(@PathVariable Long id, @Valid @RequestBody(required = false) ReasonRequest body, Authentication authentication) {
        return service.cancel(id, authentication.getName(), body == null ? null : body.reason());
    }

    @PostMapping("/{id}/confirm")
    public TicketResponse confirm(@PathVariable Long id, Authentication authentication) {
        return service.confirm(id, authentication.getName());
    }

    @PostMapping("/{id}/reopen")
    public TicketResponse reopen(@PathVariable Long id, @Valid @RequestBody(required = false) ReasonRequest body, Authentication authentication) {
        return service.reopen(id, authentication.getName(), body == null ? null : body.reason());
    }

    /** The file itself is the request body; its content decides what it is. */
    @PostMapping("/{id}/attachments")
    public ResponseEntity<TicketDetail> attach(@PathVariable Long id, @RequestParam(required = false) String name, HttpServletRequest request,
                                               Authentication authentication) throws IOException {
        byte[] data = request.getInputStream().readNBytes(5 * 1024 * 1024 + 1);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.attach(id, authentication.getName(), isAgent(authentication), name, data));
    }

    @GetMapping("/{id}/attachments/{attachmentId}")
    public ResponseEntity<byte[]> attachment(@PathVariable Long id, @PathVariable Long attachmentId, Authentication authentication) {
        FileContent file = service.attachment(id, attachmentId, authentication.getName(), isAgent(authentication));
        // pictures and PDFs may be previewed; anything else is only ever downloaded
        boolean preview = !file.contentType().startsWith("text/");
        ContentDisposition.Builder disposition = preview ? ContentDisposition.inline() : ContentDisposition.attachment();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.filename(file.fileName()).build().toString())
                .body(file.data());
    }
}
