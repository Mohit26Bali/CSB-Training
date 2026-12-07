package com.hackathon.library.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.library.dto.BookBody;
import com.hackathon.library.dto.BookResponse;
import com.hackathon.library.dto.CategoryCount;
import com.hackathon.library.dto.LibraryDashboard;
import com.hackathon.library.dto.LoanResponse;
import com.hackathon.library.entity.Book;
import com.hackathon.library.entity.Loan;
import com.hackathon.library.entity.LoanStatus;
import com.hackathon.library.entity.User;
import com.hackathon.library.exception.BusinessRuleException;
import com.hackathon.library.exception.ConflictException;
import com.hackathon.library.exception.FieldValidationException;
import com.hackathon.library.exception.ForbiddenActionException;
import com.hackathon.library.exception.InvalidStatusException;
import com.hackathon.library.exception.ResourceNotFoundException;
import com.hackathon.library.repo.BookRepository;
import com.hackathon.library.repo.LoanRepository;
import com.hackathon.library.repo.UserRepository;

/**
 * Books, reservations, issuing and returns. Every change to a book's copies first locks that book's row (under
 * READ_COMMITTED), so the last copy can only be reserved once; a member's own limits are counted under a lock on the member.
 * "Today" is read in the library's time zone (app.timezone).
 */
@Service
public class LibraryService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;

    private final BookRepository books;
    private final LoanRepository loans;
    private final UserRepository users;
    private final Clock clock;
    private final int loanDays;
    private final int finePerDay;
    private final int maxActiveLoans;

    public LibraryService(BookRepository books, LoanRepository loans, UserRepository users, Clock clock,
                          @Value("${app.library.loan-days:14}") int loanDays,
                          @Value("${app.library.fine-per-day:5}") int finePerDay,
                          @Value("${app.library.max-active-loans:3}") int maxActiveLoans) {
        this.books = books;
        this.loans = loans;
        this.users = users;
        this.clock = clock;
        this.loanDays = loanDays;
        this.finePerDay = finePerDay;
        this.maxActiveLoans = maxActiveLoans;
    }

    // ---------- catalogue (any signed-in user) ----------

    /** Search by title, author or ISBN; filter by category and by "only books I can reserve now". */
    @Transactional(readOnly = true)
    public List<BookResponse> search(String username, String search, String category, boolean availableOnly) {
        return search(username, search, category, availableOnly, null, null);
    }

    /** By title. page (from 0) and size (1 to 100) are optional; without them every match is returned. */
    @Transactional(readOnly = true)
    public List<BookResponse> search(String username, String search, String category, boolean availableOnly, Integer page, Integer size) {
        String term = likeTerm(search == null ? null : search.trim());
        String digits = search == null ? "" : search.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        String isbn = digits.isEmpty() ? null : likeTerm(digits);
        String wantedCategory = category == null || category.isBlank() ? null : category.trim().toLowerCase(Locale.ROOT);
        List<Long> ids = books.searchIds(wantedCategory, term, isbn,
                availableOnly, LoanStatus.HOLDING, pageOf(page, size));
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Book> found = books.findByIdIn(ids).stream().collect(Collectors.toMap(Book::getId, b -> b));
        Map<Long, Long> held = loans.heldCounts(ids, LoanStatus.HOLDING).stream().collect(Collectors.toMap(LoanRepository.HeldCount::getBookId, LoanRepository.HeldCount::getHeld));
        Map<Long, Loan> mine = loans.holdingOf(username, ids, LoanStatus.HOLDING).stream().collect(Collectors.toMap(l -> l.getBook().getId(), l -> l, (a, b) -> a));
        return ids.stream().map(id -> toResponse(found.get(id), held, mine)).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<String> categories() {
        return books.categories();
    }

    // ---------- member ----------

    @PreAuthorize("hasRole('MEMBER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public LoanResponse reserve(String username, Long bookId) {
        Book book = books.findByIdForUpdate(bookId).orElseThrow(() -> new FieldValidationException("bookId", "That book does not exist"));
        User member = users.findByUsernameForUpdate(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
        if (loans.existsByBookAndMemberAndStatusIn(book, member, LoanStatus.HOLDING)) {
            throw new ConflictException("You already have '" + book.getTitle() + "' reserved or on loan");
        }
        long held = loans.countByBookAndStatusIn(book, LoanStatus.HOLDING);
        if (held >= book.getTotalCopies()) {
            throw new ConflictException("'" + book.getTitle() + "' is not available right now. All " + book.getTotalCopies() + " copies are reserved or on loan.");
        }
        if (loans.existsByMemberAndStatusAndDueDateBefore(member, LoanStatus.ISSUED, today())) {
            throw new BusinessRuleException("You have an overdue book. Please return it before reserving another.");
        }
        if (loans.countByMemberAndStatusIn(member, LoanStatus.HOLDING) >= maxActiveLoans) {
            throw new BusinessRuleException("You can hold at most " + maxActiveLoans + " books (reserved or on loan) at a time");
        }
        return respond(loans.save(new Loan(book, member, now())));
    }

    @PreAuthorize("hasRole('MEMBER')")
    @Transactional(readOnly = true)
    public List<LoanResponse> myLoans(String username, LoanStatus status) {
        return myLoans(username, status, null, null, null);
    }

    /**
     * Newest first. scope: all (default), active (reserved or issued) or history (returned or cancelled). page and size are optional;
     * without them every match is returned.
     */
    @PreAuthorize("hasRole('MEMBER')")
    @Transactional(readOnly = true)
    public List<LoanResponse> myLoans(String username, LoanStatus status, String scope, Integer page, Integer size) {
        User member = users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
        String wanted = scope == null || scope.isBlank() ? "ALL" : scope.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("ALL", "ACTIVE", "HISTORY").contains(wanted)) {
            throw new FieldValidationException("scope", "Scope must be all, active or history");
        }
        return respond(inOrder(loans.mineIds(member, status, wanted, pageOf(page, size))), false);
    }

    /** A member cancels their own reservation (before the book is handed over). */
    @PreAuthorize("hasRole('MEMBER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public LoanResponse cancel(String username, Long loanId) {
        Loan loan = lockBookThenLoad(loanId);
        if (!loan.getMember().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only cancel your own reservation");
        }
        requireReserved(loan, "cancelled");
        loan.cancel(username, null, now());
        return respond(loan);
    }

    // ---------- librarian ----------

    /** Reservations and loans, newest first; filter by status and by member or book text. */
    @PreAuthorize("hasRole('LIBRARIAN')")
    @Transactional(readOnly = true)
    public List<LoanResponse> allLoans(LoanStatus status, String search) {
        return allLoans(status, search, false, false, null, null);
    }

    /**
     * overdueOnly: issued books past their due date, longest overdue first. oldestFirst: the longest-waiting reservation first.
     * page and size are optional; without them every match is returned. Reservations carry memberHasOverdue.
     */
    @PreAuthorize("hasRole('LIBRARIAN')")
    @Transactional(readOnly = true)
    public List<LoanResponse> allLoans(LoanStatus status, String search, boolean overdueOnly, boolean oldestFirst, Integer page, Integer size) {
        List<Long> ids = loans.deskIds(status, overdueOnly, oldestFirst, likeTerm(search == null ? null : search.trim()), today(), pageOf(page, size));
        return respond(inOrder(ids), true);
    }

    /** Hands the reserved book to the member and sets the due date. */
    @PreAuthorize("hasRole('LIBRARIAN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public LoanResponse issue(Long loanId, String librarian) {
        Loan loan = lockBookThenLoad(loanId);
        if (loan.getStatus() != LoanStatus.RESERVED) {
            throw new InvalidStatusException("Only a reserved book can be issued; this one is " + loan.getStatus().name().toLowerCase(Locale.ROOT));
        }
        loan.issue(librarian, today().plusDays(loanDays), now());
        return respond(loan);
    }

    /** The desk releases a reservation (for example the member never came). The member sees the reason, if one is given. */
    @PreAuthorize("hasRole('LIBRARIAN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public LoanResponse cancelAtDesk(Long loanId, String librarian, String reason) {
        Loan loan = lockBookThenLoad(loanId);
        requireReserved(loan, "cancelled");
        loan.cancel(librarian, blankToNull(reason), now());
        return respond(loan);
    }

    /** Takes the book back; the copy becomes available again and any late fine is recorded. */
    @PreAuthorize("hasRole('LIBRARIAN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public LoanResponse giveBack(Long loanId, String librarian) {
        Loan loan = lockBookThenLoad(loanId);
        if (loan.getStatus() != LoanStatus.ISSUED) {
            throw new InvalidStatusException(loan.getStatus() == LoanStatus.RETURNED ? "This book has already been returned"
                    : "Only an issued book can be returned; this one is " + loan.getStatus().name().toLowerCase(Locale.ROOT));
        }
        loan.giveBack(librarian, fineFor(loan), now());
        return respond(loan);
    }

    @PreAuthorize("hasRole('LIBRARIAN')")
    @Transactional
    public BookResponse createBook(BookBody body) {
        String isbn = normaliseIsbn(body.isbn());
        requireSensibleYear(body.publishedYear());
        if (books.existsByIsbn(isbn)) {
            throw duplicate(isbn);
        }
        try {
            Book saved = books.saveAndFlush(new Book(body.title().trim(), body.author().trim(), isbn, categoryFor(body.category()),
                    blankToNull(body.description()), body.publishedYear(), body.totalCopies()));
            return BookResponse.from(saved, saved.getTotalCopies(), null, null);
        } catch (DataIntegrityViolationException ex) { // created at the same moment
            throw duplicate(isbn);
        }
    }

    @PreAuthorize("hasRole('LIBRARIAN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public BookResponse updateBook(Long id, BookBody body) {
        Book book = books.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Book not found with id " + id));
        String isbn = normaliseIsbn(body.isbn());
        requireSensibleYear(body.publishedYear());
        if (!book.getIsbn().equals(isbn) && books.existsByIsbn(isbn)) {
            throw duplicate(isbn);
        }
        long held = loans.countByBookAndStatusIn(book, LoanStatus.HOLDING);
        if (body.totalCopies() < held) {
            throw new FieldValidationException("totalCopies", held + " copies are reserved or on loan, so there cannot be fewer than " + held);
        }
        book.update(body.title().trim(), body.author().trim(), isbn, categoryFor(body.category()), blankToNull(body.description()),
                body.publishedYear(), body.totalCopies());
        return BookResponse.from(book, (int) (book.getTotalCopies() - held), null, null);
    }

    @PreAuthorize("hasRole('LIBRARIAN')")
    @Transactional(readOnly = true)
    public LibraryDashboard dashboard() {
        LocalDate today = today();
        int copies = (int) books.totalCopies();
        long heldTotal = loans.countByStatusIn(LoanStatus.HOLDING);
        long reserved = loans.countByStatus(LoanStatus.RESERVED);
        Map<String, Long> heldBy = loans.heldByCategory(LoanStatus.HOLDING).stream().collect(Collectors.toMap(LoanRepository.CategoryHeld::getCategory, LoanRepository.CategoryHeld::getHeld));
        List<CategoryCount> categories = books.totalsByCategory().stream()
                .map(c -> new CategoryCount(c.getCategory(), (int) c.getTitles(), (int) c.getCopies(), (int) (c.getCopies() - heldBy.getOrDefault(c.getCategory(), 0L))))
                .collect(Collectors.toList());
        List<LoanResponse> overdue = respond(loans.findByStatusAndDueDateBeforeOrderByDueDateAsc(LoanStatus.ISSUED, today), false);
        List<LoanResponse> waiting = respond(loans.findByStatusOrderByReservedAtAsc(LoanStatus.RESERVED, PageRequest.of(0, 5)), true);
        int fines = (int) loans.finesTotal();
        return new LibraryDashboard((int) books.count(), copies, (int) (copies - heldTotal), reserved, heldTotal - reserved,
                overdue.size(), fines, categories, overdue, fines, waiting);
    }

    // ---------- helpers ----------

    private LocalDate today() {
        return LocalDate.now(clock);
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    /** Locks the loan's book row first, then loads the loan, so the loan is never read stale. */
    private Loan lockBookThenLoad(Long loanId) {
        Long bookId = loans.bookIdOf(loanId).orElseThrow(() -> new ResourceNotFoundException("Loan not found with id " + loanId));
        books.findByIdForUpdate(bookId);
        return loans.findById(loanId).orElseThrow();
    }

    private void requireReserved(Loan loan, String verb) {
        if (loan.getStatus() != LoanStatus.RESERVED) {
            throw new InvalidStatusException("Only a reservation can be " + verb + "; this one is " + loan.getStatus().name().toLowerCase(Locale.ROOT));
        }
    }

    private BookResponse toResponse(Book b, Map<Long, Long> held, Map<Long, Loan> mine) {
        Loan own = mine.get(b.getId());
        return BookResponse.from(b, (int) Math.max(0, b.getTotalCopies() - held.getOrDefault(b.getId(), 0L)),
                own == null ? null : own.getStatus().name(), own == null ? null : own.getId());
    }

    private LoanResponse respond(Loan loan) {
        return respond(List.of(loan), false).get(0);
    }

    private List<LoanResponse> respond(List<Loan> rows, boolean forDesk) {
        LocalDate today = today();
        Set<Long> overdueMembers = forDesk && rows.stream().anyMatch(l -> l.getStatus() == LoanStatus.RESERVED)
                ? new HashSet<>(loans.overdueMemberIds(today)) : Set.of();
        return rows.stream().map(l -> {
            long late = daysOverdue(l, today);
            int fine = l.getStatus() == LoanStatus.RETURNED ? (l.getFine() == null ? 0 : l.getFine()) : (int) (late * finePerDay);
            long waiting = l.getStatus() == LoanStatus.RESERVED ? Math.max(0, ChronoUnit.DAYS.between(l.getReservedAt().toLocalDate(), today)) : 0;
            boolean flagged = l.getStatus() == LoanStatus.RESERVED && overdueMembers.contains(l.getMember().getId());
            return LoanResponse.from(l, late, fine, waiting, flagged);
        }).collect(Collectors.toList());
    }

    private List<Loan> inOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Loan> byId = loans.findByIdIn(ids).stream().collect(Collectors.toMap(Loan::getId, l -> l));
        return ids.stream().map(byId::get).collect(Collectors.toList());
    }

    /** Whole days past the due date for a book that is still out (0 otherwise). */
    private long daysOverdue(Loan l, LocalDate today) {
        if (l.getStatus() != LoanStatus.ISSUED || l.getDueDate() == null) {
            return 0;
        }
        return Math.max(0, ChronoUnit.DAYS.between(l.getDueDate(), today));
    }

    private int fineFor(Loan l) {
        return (int) (daysOverdue(l, today()) * finePerDay);
    }

    /** "50%_off" is searched as written, so the LIKE wildcards are escaped. */
    private static String likeTerm(String search) {
        if (search == null || search.isBlank()) {
            return null;
        }
        return "%" + search.toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }

    private static Pageable pageOf(Integer page, Integer size) {
        if (page == null && size == null) {
            return Pageable.unpaged();
        }
        if (page != null && page < 0) {
            throw new FieldValidationException("page", "Page starts at 0");
        }
        if (size != null && (size < 1 || size > MAX_PAGE_SIZE)) {
            throw new FieldValidationException("size", "Size must be between 1 and " + MAX_PAGE_SIZE);
        }
        return PageRequest.of(page == null ? 0 : page, size == null ? DEFAULT_PAGE_SIZE : size);
    }

    /** A category typed as "fiction" or "Fiction " joins the existing "Fiction" instead of becoming a second one. */
    private String categoryFor(String typed) {
        String clean = typed.trim().replaceAll("\\s+", " ");
        return books.categories().stream().filter(c -> c.equalsIgnoreCase(clean)).findFirst().orElse(clean);
    }

    private void requireSensibleYear(Integer year) {
        int latest = today().getYear() + 1;
        if (year != null && year > latest) {
            throw new FieldValidationException("publishedYear", "A book cannot be published later than " + latest);
        }
    }

    /** "978-0-13-468599-1" -> "9780134685991"; 10 digits (last may be X) or 13 digits, with a correct check digit. */
    static String normaliseIsbn(String raw) {
        String isbn = raw.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        if (!isbn.matches("\\d{9}[\\dX]|\\d{13}")) {
            throw new FieldValidationException("isbn", "Enter a valid 10 or 13 digit ISBN");
        }
        if (!hasValidCheckDigit(isbn)) {
            throw new FieldValidationException("isbn", "The last digit of this ISBN does not fit the others. Please check the number");
        }
        return isbn;
    }

    static boolean hasValidCheckDigit(String isbn) {
        if (isbn.length() == 13) {
            int sum = 0;
            for (int i = 0; i < 12; i++) {
                sum += (isbn.charAt(i) - '0') * (i % 2 == 0 ? 1 : 3);
            }
            return (10 - sum % 10) % 10 == isbn.charAt(12) - '0';
        }
        int sum = 0;
        for (int i = 0; i < 10; i++) {
            char c = isbn.charAt(i);
            sum += (10 - i) * (c == 'X' ? 10 : c - '0');
        }
        return sum % 11 == 0;
    }

    private FieldValidationException duplicate(String isbn) {
        return new FieldValidationException("isbn", "A book with ISBN " + isbn + " already exists");
    }

    private String blankToNull(String text) {
        return (text == null || text.isBlank()) ? null : text.trim();
    }
}
