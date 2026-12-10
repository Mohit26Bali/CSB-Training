package com.hackathon.asset.controller;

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

import com.hackathon.asset.dto.AcceptBody;
import com.hackathon.asset.dto.AssetBody;
import com.hackathon.asset.dto.AssetCounts;
import com.hackathon.asset.dto.AssetDashboard;
import com.hackathon.asset.dto.AssetResponse;
import com.hackathon.asset.dto.AssignBody;
import com.hackathon.asset.dto.AssignmentResponse;
import com.hackathon.asset.dto.DueBody;
import com.hackathon.asset.dto.EmployeeResponse;
import com.hackathon.asset.dto.EventResponse;
import com.hackathon.asset.dto.NoteBody;
import com.hackathon.asset.dto.StatusBody;
import com.hackathon.asset.dto.TransferBody;
import com.hackathon.asset.entity.AssetCategory;
import com.hackathon.asset.entity.AssetStatus;
import com.hackathon.asset.entity.AssignmentStatus;
import com.hackathon.asset.service.AssetService;

import jakarta.validation.Valid;

/** Asset admin endpoints: the register, handing assets over and taking them back, history, employees and the dashboard. */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AssetService service;

    public AdminController(AssetService service) {
        this.service = service;
    }

    @GetMapping("/assets")
    public List<AssetResponse> assets(@RequestParam(required = false) AssetStatus status, @RequestParam(required = false) AssetCategory category,
                                      @RequestParam(required = false) String search, @RequestParam(required = false) String sort,
                                      @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.assets(status, category, search, sort, page, size);
    }

    @GetMapping("/assets/counts")
    public AssetCounts counts() {
        return service.counts();
    }

    @GetMapping("/assets/{id}")
    public AssetResponse asset(@PathVariable Long id) {
        return service.asset(id);
    }

    @PostMapping("/assets")
    public ResponseEntity<AssetResponse> create(@Valid @RequestBody AssetBody body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createAsset(body));
    }

    @PutMapping("/assets/{id}")
    public AssetResponse update(@PathVariable Long id, @Valid @RequestBody AssetBody body) {
        return service.updateAsset(id, body);
    }

    @PutMapping("/assets/{id}/status")
    public AssetResponse status(@PathVariable Long id, @Valid @RequestBody StatusBody body) {
        return service.changeStatus(id, body.status());
    }

    @PostMapping("/assets/{id}/lost")
    public AssetResponse lost(@PathVariable Long id, @Valid @RequestBody(required = false) NoteBody body, Authentication authentication) {
        return service.markLost(authentication.getName(), id, note(body));
    }

    @PostMapping("/assets/{id}/found")
    public AssetResponse found(@PathVariable Long id, @Valid @RequestBody(required = false) NoteBody body, Authentication authentication) {
        return service.markFound(authentication.getName(), id, note(body));
    }

    @PostMapping("/assets/{id}/assign")
    public ResponseEntity<AssignmentResponse> assign(@PathVariable Long id, @Valid @RequestBody AssignBody body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.assign(authentication.getName(), id, body));
    }

    @GetMapping("/assets/{id}/history")
    public List<AssignmentResponse> history(@PathVariable Long id, @RequestParam(required = false) Integer page,
                                            @RequestParam(required = false) Integer size) {
        return service.history(id, page, size);
    }

    @GetMapping("/assets/{id}/events")
    public List<EventResponse> events(@PathVariable Long id, @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.events(id, page, size);
    }

    @GetMapping("/assignments")
    public List<AssignmentResponse> assignments(@RequestParam(required = false) AssignmentStatus status,
                                                @RequestParam(required = false, defaultValue = "false") boolean overdue,
                                                @RequestParam(required = false) String search, @RequestParam(required = false) Integer page,
                                                @RequestParam(required = false) Integer size) {
        return service.openAssignments(status, overdue, search, page, size);
    }

    @PutMapping("/assignments/{id}/accept")
    public AssignmentResponse accept(@PathVariable Long id, @Valid @RequestBody AcceptBody body, Authentication authentication) {
        return service.accept(authentication.getName(), id, body);
    }

    @PostMapping("/assignments/{id}/transfer")
    public ResponseEntity<AssignmentResponse> transfer(@PathVariable Long id, @Valid @RequestBody TransferBody body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.transfer(authentication.getName(), id, body));
    }

    @PostMapping("/assignments/{id}/cancel")
    public AssignmentResponse cancel(@PathVariable Long id, @Valid @RequestBody(required = false) NoteBody body, Authentication authentication) {
        return service.cancel(authentication.getName(), id, note(body));
    }

    @PutMapping("/assignments/{id}/due")
    public AssignmentResponse due(@PathVariable Long id, @Valid @RequestBody DueBody body, Authentication authentication) {
        return service.changeDueDate(authentication.getName(), id, body.dueDate());
    }

    @GetMapping("/employees")
    public List<EmployeeResponse> employees(@RequestParam(required = false) String view, @RequestParam(required = false) String search,
                                            @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
        return service.employees(view, search, page, size);
    }

    @PutMapping("/employees/{id}/active")
    public EmployeeResponse active(@PathVariable Long id, @RequestParam boolean value) {
        return service.setEmployeeActive(id, value);
    }

    @PostMapping("/employees/{id}/collect")
    public List<AssignmentResponse> collect(@PathVariable Long id, Authentication authentication) {
        return service.collect(authentication.getName(), id);
    }

    @GetMapping("/dashboard")
    public AssetDashboard dashboard() {
        return service.dashboard();
    }

    private static String note(NoteBody body) {
        return body == null ? null : body.note();
    }
}
