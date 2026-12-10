package com.hackathon.expense.service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.expense.dto.CategoryTotal;
import com.hackathon.expense.dto.ExpenseRequest;
import com.hackathon.expense.dto.ExpenseResponse;
import com.hackathon.expense.dto.HistoryEntry;
import com.hackathon.expense.dto.ManagerDashboard;
import com.hackathon.expense.dto.ReceiptFile;
import com.hackathon.expense.dto.StatusSummary;
import com.hackathon.expense.entity.Expense;
import com.hackathon.expense.entity.ExpenseCategory;
import com.hackathon.expense.entity.ExpenseEvent;
import com.hackathon.expense.entity.ExpenseStatus;
import com.hackathon.expense.entity.Receipt;
import com.hackathon.expense.entity.User;
import com.hackathon.expense.exception.ConflictException;
import com.hackathon.expense.exception.FieldValidationException;
import com.hackathon.expense.exception.ForbiddenActionException;
import com.hackathon.expense.exception.InvalidStatusException;
import com.hackathon.expense.exception.ResourceNotFoundException;
import com.hackathon.expense.repo.ExpenseEventRepository;
import com.hackathon.expense.repo.ExpenseRepository;
import com.hackathon.expense.repo.ReceiptRepository;
import com.hackathon.expense.repo.UserRepository;

/**
 * Claims, their receipts, decisions and payment. Every change to a claim takes its row lock first (under READ_COMMITTED), so two people can
 * never decide, edit or pay the same claim at once. Submitting locks the claimant's row, so a double click cannot slip a duplicate past.
 */
@Service
public class ExpenseService {

    static final int MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
    private static final EnumSet<ExpenseStatus> ALL = EnumSet.allOf(ExpenseStatus.class);
    private static final EnumSet<ExpenseStatus> WAITING = EnumSet.of(ExpenseStatus.PENDING, ExpenseStatus.AWAITING_SECOND);
    private static final EnumSet<ExpenseStatus> AGREED = EnumSet.of(ExpenseStatus.APPROVED, ExpenseStatus.PAID);
    /** Claims that no longer count when looking for a duplicate. */
    private static final EnumSet<ExpenseStatus> DEAD = EnumSet.of(ExpenseStatus.WITHDRAWN, ExpenseStatus.REJECTED);

    private final ExpenseRepository expenses;
    private final UserRepository users;
    private final ReceiptRepository receipts;
    private final ExpenseEventRepository events;
    private final Clock clock;
    private final BigDecimal maxAmount;
    private final BigDecimal secondApprovalAbove;
    private final BigDecimal receiptFrom;
    private final int maxAgeDays;

    public ExpenseService(ExpenseRepository expenses, UserRepository users, ReceiptRepository receipts, ExpenseEventRepository events, Clock clock,
                          @Value("${app.expense.max-amount:500000}") BigDecimal maxAmount,
                          @Value("${app.expense.second-approval-above:50000}") BigDecimal secondApprovalAbove,
                          @Value("${app.expense.receipt-from:500}") BigDecimal receiptFrom,
                          @Value("${app.expense.max-age-days:90}") int maxAgeDays) {
        this.expenses = expenses;
        this.users = users;
        this.receipts = receipts;
        this.events = events;
        this.clock = clock;
        this.maxAmount = maxAmount;
        this.secondApprovalAbove = secondApprovalAbove;
        this.receiptFrom = receiptFrom;
        this.maxAgeDays = maxAgeDays;
    }

    // ---------- claimant (an employee, or a manager claiming their own) ----------

    @PreAuthorize("hasAnyRole('EMPLOYEE', 'MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ExpenseResponse submit(String username, ExpenseRequest request) {
        User claimant = users.findByUsernameForUpdate(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
        ExpenseCategory category = check(request);
        requireNotDuplicate(username, request, category, null);
        Expense expense = new Expense(claimant, request.expenseDate(), category, request.amount(), request.description().trim());
        expense.setSubmittedAt(now());
        Expense saved = expenses.save(expense);
        log(saved, username, "Submitted");
        return view(saved);
    }

    /** Corrects a claim that is pending or was returned; it then waits for a decision again. */
    @PreAuthorize("hasAnyRole('EMPLOYEE', 'MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ExpenseResponse edit(String username, Long id, ExpenseRequest request) {
        Expense expense = lockOwn(username, id);
        requireEditable(expense);
        ExpenseCategory category = check(request);
        requireNotDuplicate(username, request, category, id);
        boolean returned = expense.getStatus() == ExpenseStatus.RETURNED;
        expense.edit(request.expenseDate(), category, request.amount(), request.description().trim(), now());
        log(expense, username, returned ? "Corrected and sent again" : "Edited");
        return view(expense);
    }

    @PreAuthorize("hasAnyRole('EMPLOYEE', 'MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ExpenseResponse withdraw(String username, Long id) {
        Expense expense = lockOwn(username, id);
        requireEditable(expense);
        expense.withdraw();
        log(expense, username, "Withdrawn");
        return view(expense);
    }

    /** Stores the file after checking, by its first bytes, that it really is a PDF, PNG or JPEG. */
    @PreAuthorize("hasAnyRole('EMPLOYEE', 'MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ExpenseResponse attach(String username, Long id, String fileName, byte[] data) {
        Expense expense = lockOwn(username, id);
        requireEditable(expense);
        if (data == null || data.length == 0) {
            throw new FieldValidationException("receipt", "Choose a file");
        }
        if (data.length > MAX_RECEIPT_BYTES) {
            throw new FieldValidationException("receipt", "The file must be 5 MB or smaller");
        }
        String type = typeOf(data);
        if (type == null) {
            throw new FieldValidationException("receipt", "The receipt must be a PDF, PNG or JPEG file");
        }
        Receipt receipt = receipts.forExpense(id).orElseGet(() -> new Receipt(expense));
        receipt.replace(safeName(fileName, type), type, data, now());
        receipts.save(receipt);
        log(expense, username, "Receipt added");
        return view(expense);
    }

    /** The file, for the claim's owner or any manager. To anyone else the claim does not exist. */
    @PreAuthorize("hasAnyRole('EMPLOYEE', 'MANAGER')")
    @Transactional(readOnly = true)
    public ReceiptFile receipt(Long id, String username, boolean manager) {
        visible(id, username, manager);
        Receipt r = receipts.forExpense(id).orElseThrow(() -> new ResourceNotFoundException("This claim has no receipt"));
        return new ReceiptFile(r.getFileName(), r.getContentType(), r.getData());
    }

    @PreAuthorize("hasAnyRole('EMPLOYEE', 'MANAGER')")
    @Transactional(readOnly = true)
    public List<HistoryEntry> history(Long id, String username, boolean manager) {
        return events.findByExpenseOrderByHappenedAtAscIdAsc(visible(id, username, manager)).stream()
                .map(e -> new HistoryEntry(e.getStatus().name(), e.getActor(), e.getNote(), e.getHappenedAt())).toList();
    }

    @PreAuthorize("hasAnyRole('EMPLOYEE', 'MANAGER')")
    @Transactional(readOnly = true)
    public List<ExpenseResponse> myExpenses(String username, ExpenseStatus status, String category, String search) {
        return list(username, status, category, search, null, null);
    }

    @PreAuthorize("hasAnyRole('EMPLOYEE', 'MANAGER')")
    @Transactional(readOnly = true)
    public List<ExpenseResponse> myExpenses(String username, ExpenseStatus status, String category, String search, Integer page, Integer size) {
        return list(username, status, category, search, page, size);
    }

    @PreAuthorize("hasAnyRole('EMPLOYEE', 'MANAGER')")
    @Transactional(readOnly = true)
    public StatusSummary mySummary(String username) {
        return summarize(expenses.totalsByStatus(username));
    }

    // ---------- manager ----------

    @PreAuthorize("hasRole('MANAGER')")
    @Transactional(readOnly = true)
    public List<ExpenseResponse> allExpenses(ExpenseStatus status, String category, String search) {
        return list(null, status, category, search, null, null);
    }

    @PreAuthorize("hasRole('MANAGER')")
    @Transactional(readOnly = true)
    public List<ExpenseResponse> allExpenses(ExpenseStatus status, String category, String search, Integer page, Integer size) {
        return list(null, status, category, search, page, size);
    }

    /** A large claim needs two different managers; anything at or above the receipt amount needs a receipt. */
    @PreAuthorize("hasRole('MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ExpenseResponse approve(Long id, String manager) {
        Expense expense = lockToDecide(id, manager);
        if (needsReceipt(expense) && !receipts.existsFor(id)) {
            throw new ConflictException("A receipt is needed from " + receiptFrom.toPlainString() + " rupees. Return the claim for changes.");
        }
        if (expense.getAmount().compareTo(secondApprovalAbove) > 0) {
            if (expense.getStatus() == ExpenseStatus.PENDING) {
                expense.firstApproval(manager);
                log(expense, manager, "First approval; a second manager must approve");
                return view(expense);
            }
            if (manager.equals(expense.getFirstApprovedBy())) {
                throw new ForbiddenActionException("A different manager must give the second approval");
            }
        }
        expense.decide(ExpenseStatus.APPROVED, manager, null, now());
        log(expense, manager, "Approved");
        return view(expense);
    }

    @PreAuthorize("hasRole('MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ExpenseResponse reject(Long id, String reason, String manager) {
        if (reason == null || reason.isBlank()) {
            throw new FieldValidationException("reason", "A reason is required when rejecting an expense");
        }
        Expense expense = lockToDecide(id, manager);
        expense.decide(ExpenseStatus.REJECTED, manager, reason.trim(), now());
        log(expense, manager, reason.trim());
        return view(expense);
    }

    /** "Needs changes": the claimant edits it and sends it again. */
    @PreAuthorize("hasRole('MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ExpenseResponse sendBack(Long id, String note, String manager) {
        if (note == null || note.isBlank()) {
            throw new FieldValidationException("note", "Say what needs changing");
        }
        Expense expense = lockToDecide(id, manager);
        expense.sendBack(note.trim());
        log(expense, manager, note.trim());
        return view(expense);
    }

    /** Marks approved claims as paid with one reference: all of them, or none. Locked lowest id first. */
    @PreAuthorize("hasRole('MANAGER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public List<ExpenseResponse> pay(List<Long> ids, String reference, String manager) {
        if (reference == null || reference.isBlank()) {
            throw new FieldValidationException("reference", "Give the payment reference");
        }
        List<ExpenseResponse> paid = new ArrayList<>();
        for (Long id : ids.stream().distinct().sorted().toList()) {
            Expense expense = lock(id);
            if (expense.getEmployee().getUsername().equals(manager)) {
                throw new ForbiddenActionException("Another manager must pay your own claim");
            }
            if (expense.getStatus() != ExpenseStatus.APPROVED) {
                throw new InvalidStatusException("Claim " + id + " is " + expense.getStatus() + ", so it cannot be paid");
            }
            expense.pay(manager, reference.trim(), now());
            log(expense, manager, "Paid: " + reference.trim());
            paid.add(view(expense));
        }
        return paid;
    }

    /** Approved and paid claims in a date range, for payroll or accounts. */
    @PreAuthorize("hasRole('MANAGER')")
    @Transactional(readOnly = true)
    public byte[] export(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from)) {
            throw new FieldValidationException("to", "Choose a start date and an end date on or after it");
        }
        StringBuilder csv = new StringBuilder("claim,date,employee,username,category,amount,status,approved by,paid on,reference,description\r\n");
        for (Expense e : expenses.forExport(AGREED, from, to)) {
            csv.append(String.join(",", String.valueOf(e.getId()), e.getExpenseDate().toString(), cell(e.getEmployee().getFullname()),
                    cell(e.getEmployee().getUsername()), cell(e.getCategory().getLabel()), e.getAmount().toPlainString(), e.getStatus().name(),
                    cell(e.getDecidedBy()), e.getPaidAt() == null ? "" : e.getPaidAt().toLocalDate().toString(), cell(e.getPaymentReference()),
                    cell(e.getDescription()))).append("\r\n");
        }
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    @PreAuthorize("hasRole('MANAGER')")
    @Transactional(readOnly = true)
    public ManagerDashboard dashboard() {
        List<Object[]> rows = expenses.totalsByStatus(null);
        List<CategoryTotal> byCategory = expenses.totalsByCategory(AGREED).stream()
                .map(r -> new CategoryTotal(((ExpenseCategory) r[0]).name(), ((ExpenseCategory) r[0]).getLabel(), (Long) r[1], (BigDecimal) r[2]))
                .sorted(Comparator.comparing(CategoryTotal::amount).reversed()).toList();
        return new ManagerDashboard(summarize(rows), byCategory, expenses.oldest(WAITING), count(rows, EnumSet.of(ExpenseStatus.APPROVED)),
                amount(rows, EnumSet.of(ExpenseStatus.APPROVED)), count(rows, EnumSet.of(ExpenseStatus.AWAITING_SECOND)));
    }

    @Transactional(readOnly = true)
    public List<Map<String, String>> categories() {
        return Arrays.stream(ExpenseCategory.values())
                .map(c -> Map.of("value", c.name(), "label", c.getLabel()))
                .collect(Collectors.toList());
    }

    // ---------- helpers ----------

    private ExpenseCategory check(ExpenseRequest request) {
        ExpenseCategory category = parseCategory(request.category());
        LocalDate today = LocalDate.now(clock);
        if (request.expenseDate().isAfter(today)) {
            throw new FieldValidationException("expenseDate", "Expense date cannot be in the future");
        }
        if (request.expenseDate().isBefore(today.minusDays(maxAgeDays))) {
            throw new FieldValidationException("expenseDate", "Claims older than " + maxAgeDays + " days are not accepted");
        }
        if (request.amount().compareTo(maxAmount) > 0) {
            throw new FieldValidationException("amount", "A single claim can be at most " + maxAmount.toPlainString() + " rupees");
        }
        return category;
    }

    private void requireNotDuplicate(String username, ExpenseRequest r, ExpenseCategory category, Long self) {
        if (!r.duplicateConfirmed() && expenses.countSame(username, r.expenseDate(), category, r.amount(), DEAD, self) > 0) {
            throw new ConflictException("You already have a claim for this date, category and amount. Confirm to submit it anyway.");
        }
    }

    private Expense lock(Long id) {
        return expenses.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
    }

    private Expense lockOwn(String username, Long id) {
        Expense expense = lock(id);
        if (!expense.getEmployee().getUsername().equals(username)) {
            throw notFound(id);
        }
        return expense;
    }

    private static void requireEditable(Expense expense) {
        if (!expense.getStatus().isEditable()) {
            throw new InvalidStatusException("A claim that is " + expense.getStatus() + " can no longer be changed");
        }
    }

    private Expense lockToDecide(Long id, String manager) {
        Expense expense = lock(id);
        if (expense.getEmployee().getUsername().equals(manager)) {
            throw new ForbiddenActionException("You cannot approve or reject your own expense");
        }
        if (!expense.getStatus().isDecidable()) {
            throw new InvalidStatusException("Expense is already " + expense.getStatus() + " and cannot be processed again");
        }
        return expense;
    }

    private Expense visible(Long id, String username, boolean manager) {
        return expenses.findById(id).filter(e -> manager || e.getEmployee().getUsername().equals(username)).orElseThrow(() -> notFound(id));
    }

    private boolean needsReceipt(Expense e) {
        return e.getAmount().compareTo(receiptFrom) >= 0;
    }

    private List<ExpenseResponse> list(String owner, ExpenseStatus status, String category, String search, Integer page, Integer size) {
        ExpenseCategory wanted = category == null || category.isBlank() ? null : parseCategory(category);
        return views(expenses.searchIds(owner, status == null ? ALL : EnumSet.of(status), wanted, Paging.like(search), Paging.of(page, size)));
    }

    private ExpenseResponse view(Expense e) {
        boolean duplicate = !expenses.duplicatesAmong(List.of(e.getId()), DEAD).isEmpty();
        return ExpenseResponse.from(e, receipts.existsFor(e.getId()), needsReceipt(e), duplicate);
    }

    /** The rows for these ids, in the same order, with receipts and duplicates looked up once for all of them. */
    private List<ExpenseResponse> views(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Expense> byId = expenses.findByIdIn(ids).stream().collect(Collectors.toMap(Expense::getId, Function.identity()));
        Set<Long> withReceipt = new HashSet<>(receipts.expenseIdsWithReceipt(ids));
        Set<Long> duplicates = new HashSet<>(expenses.duplicatesAmong(ids, DEAD));
        return ids.stream().map(byId::get)
                .map(e -> ExpenseResponse.from(e, withReceipt.contains(e.getId()), needsReceipt(e), duplicates.contains(e.getId()))).toList();
    }

    private StatusSummary summarize(List<Object[]> rows) {
        return new StatusSummary(count(rows, WAITING), amount(rows, WAITING), count(rows, AGREED), amount(rows, AGREED),
                count(rows, EnumSet.of(ExpenseStatus.REJECTED)), amount(rows, EnumSet.of(ExpenseStatus.REJECTED)),
                count(rows, EnumSet.of(ExpenseStatus.PAID)), amount(rows, EnumSet.of(ExpenseStatus.PAID)),
                count(rows, EnumSet.of(ExpenseStatus.RETURNED)));
    }

    private static long count(List<Object[]> rows, Set<ExpenseStatus> statuses) {
        return rows.stream().filter(r -> statuses.contains((ExpenseStatus) r[0])).mapToLong(r -> (Long) r[1]).sum();
    }

    private static BigDecimal amount(List<Object[]> rows, Set<ExpenseStatus> statuses) {
        return rows.stream().filter(r -> statuses.contains((ExpenseStatus) r[0])).map(r -> (BigDecimal) r[2]).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private void log(Expense expense, String actor, String note) {
        events.save(new ExpenseEvent(expense, actor, note, now()));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    private static ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Expense not found with id " + id);
    }

    private ExpenseCategory parseCategory(String value) {
        try {
            return ExpenseCategory.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new FieldValidationException("category", "Unknown category '" + value + "'");
        }
    }

    /** The real type from the first bytes; the name and header a client sends are not trusted. */
    private static String typeOf(byte[] d) {
        if (d.length > 4 && d[0] == '%' && d[1] == 'P' && d[2] == 'D' && d[3] == 'F' && d[4] == '-') {
            return "application/pdf";
        }
        if (d.length > 8 && (d[0] & 0xFF) == 0x89 && d[1] == 'P' && d[2] == 'N' && d[3] == 'G' && d[4] == 13 && d[5] == 10 && d[6] == 26 && d[7] == 10) {
            return "image/png";
        }
        if (d.length > 3 && (d[0] & 0xFF) == 0xFF && (d[1] & 0xFF) == 0xD8 && (d[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        return null;
    }

    private static String safeName(String name, String type) {
        String base = name == null ? "" : name.replaceAll("[^A-Za-z0-9._ -]", "_").trim();
        base = base.replaceAll("\\.[A-Za-z0-9]{1,5}$", "");
        if (base.isBlank()) {
            base = "receipt";
        }
        String extension = type.equals("application/pdf") ? ".pdf" : type.equals("image/png") ? ".png" : ".jpg";
        return (base.length() > 80 ? base.substring(0, 80) : base) + extension;
    }

    /** A CSV cell: quoted, and never starting with a character a spreadsheet would run as a formula. */
    static String cell(String value) {
        if (value == null) {
            return "";
        }
        String v = value.isEmpty() || "=+-@\t\r".indexOf(value.charAt(0)) < 0 ? value : "'" + value;
        return "\"" + v.replace("\"", "\"\"") + "\"";
    }
}
