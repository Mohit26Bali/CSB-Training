package com.hackathon.expense.controller;

import java.time.LocalDate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import com.hackathon.expense.dto.HistoryEntry;
import com.hackathon.expense.dto.NoteRequest;
import com.hackathon.expense.dto.PaymentRequest;

import java.util.List;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.hackathon.expense.dto.ExpenseResponse;
import com.hackathon.expense.dto.ManagerDashboard;
import com.hackathon.expense.dto.RejectRequest;
import com.hackathon.expense.entity.ExpenseStatus;
import com.hackathon.expense.service.ExpenseService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/manager")
public class ManagerExpenseController {

    private final ExpenseService expenseService;

    public ManagerExpenseController(ExpenseService expenseService) {
        this.expenseService = expenseService;
    }

    @GetMapping("/expenses")
    public List<ExpenseResponse> list(@RequestParam(required = false) ExpenseStatus status,
                                      @RequestParam(required = false) String category,
                                      @RequestParam(required = false) String search,
                                      @RequestParam(required = false) Integer page,
                                      @RequestParam(required = false) Integer size) {
        return expenseService.allExpenses(status, category, search, page, size);
    }

    @PutMapping("/expenses/{id}/return")
    public ExpenseResponse sendBack(@PathVariable Long id, @Valid @RequestBody NoteRequest request, Authentication authentication) {
        return expenseService.sendBack(id, request.note(), authentication.getName());
    }

    @PostMapping("/payments")
    public List<ExpenseResponse> pay(@Valid @RequestBody PaymentRequest request, Authentication authentication) {
        return expenseService.pay(request.ids(), request.reference(), authentication.getName());
    }

    @GetMapping("/expenses/{id}/receipt")
    public ResponseEntity<byte[]> receipt(@PathVariable Long id, Authentication authentication) {
        return Receipts.response(expenseService.receipt(id, authentication.getName(), true));
    }

    @GetMapping("/expenses/{id}/history")
    public List<HistoryEntry> history(@PathVariable Long id, Authentication authentication) {
        return expenseService.history(id, authentication.getName(), true);
    }

    @GetMapping("/expenses/export")
    public ResponseEntity<byte[]> export(@RequestParam LocalDate from, @RequestParam LocalDate to) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, "text/csv; charset=utf-8")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=expenses-" + from + "-to-" + to + ".csv")
                .body(expenseService.export(from, to));
    }

    @PutMapping("/expenses/{id}/approve")
    public ExpenseResponse approve(@PathVariable Long id, Authentication authentication) {
        return expenseService.approve(id, authentication.getName());
    }

    @PutMapping("/expenses/{id}/reject")
    public ExpenseResponse reject(@PathVariable Long id, @Valid @RequestBody RejectRequest request,
                                  Authentication authentication) {
        return expenseService.reject(id, request.reason(), authentication.getName());
    }

    @GetMapping("/dashboard")
    public ManagerDashboard dashboard() {
        return expenseService.dashboard();
    }
}
