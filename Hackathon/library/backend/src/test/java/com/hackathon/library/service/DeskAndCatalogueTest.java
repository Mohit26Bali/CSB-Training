package com.hackathon.library.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.library.dto.BookBody;
import com.hackathon.library.dto.BookResponse;
import com.hackathon.library.dto.LoanResponse;
import com.hackathon.library.entity.Book;
import com.hackathon.library.entity.Loan;
import com.hackathon.library.entity.LoanStatus;
import com.hackathon.library.entity.Role;
import com.hackathon.library.entity.User;
import com.hackathon.library.exception.FieldValidationException;
import com.hackathon.library.exception.InvalidStatusException;
import com.hackathon.library.repo.BookRepository;
import com.hackathon.library.repo.LoanRepository;
import com.hackathon.library.repo.UserRepository;

@SpringBootTest
@ActiveProfiles("test")
class DeskAndCatalogueTest {

    @Autowired LibraryService library;
    @Autowired BookRepository books;
    @Autowired LoanRepository loans;
    @Autowired UserRepository users;

    Book java;
    Book single;
    Book dune;
    User m1;
    User m2;

    @BeforeEach
    void setUp() {
        loans.deleteAll();
        books.deleteAll();
        users.deleteAll();
        users.save(new User("lib", "x", "Librarian Lata", Role.LIBRARIAN));
        m1 = users.save(new User("m1", "x", "Member One", Role.MEMBER));
        m2 = users.save(new User("m2", "x", "Member Two", Role.MEMBER));
        java = books.save(new Book("Effective Java", "Joshua Bloch", "9780134685991", "Technology", null, 2018, 2));
        single = books.save(new Book("The Pragmatic Programmer", "Hunt & Thomas", "9780135957059", "Technology", null, 1999, 1));
        dune = books.save(new Book("Dune", "Frank Herbert", "9780441172719", "Fiction", null, 1965, 3));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static void as(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "x", AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    private LoanResponse reserve(String member, Book book) {
        as(member, Role.MEMBER);
        return library.reserve(member, book.getId());
    }

    /** A reservation made some days ago. */
    private Loan reservedDaysAgo(User member, Book book, int days) {
        return loans.save(new Loan(book, member, LocalDateTime.now().minusDays(days)));
    }

    private void overdue(User member, Book book, int days) {
        Loan l = new Loan(book, member, LocalDateTime.now().minusDays(days + 14));
        l.issue("lib", LocalDate.now().minusDays(days));
        loans.save(l);
    }

    // ---------- the desk can release a reservation ----------

    @Test
    void theDeskCancelsAReservationAndTheMemberSeesWhoAndWhy() {
        LoanResponse r = reserve("m1", single);
        assertEquals(0, library.search("m2", "pragmatic", null, false).get(0).availableCopies());
        as("lib", Role.LIBRARIAN);
        LoanResponse cancelled = library.cancelAtDesk(r.id(), "lib", " Not collected in a week ");
        assertEquals("CANCELLED", cancelled.status());
        assertEquals("lib", cancelled.cancelledBy());
        assertEquals("Not collected in a week", cancelled.cancelReason());
        assertNotNull(cancelled.cancelledAt());
        assertEquals(1, library.search("m2", "pragmatic", null, true).get(0).availableCopies(), "the copy is free again");
        as("m1", Role.MEMBER);
        assertEquals("Not collected in a week", library.myLoans("m1", null).get(0).cancelReason());
    }

    @Test
    void theDeskCannotCancelAnIssuedBookAndAMemberCannotUseTheDeskCancel() {
        LoanResponse r = reserve("m1", java);
        as("lib", Role.LIBRARIAN);
        library.issue(r.id(), "lib");
        assertThrows(InvalidStatusException.class, () -> library.cancelAtDesk(r.id(), "lib", null));
        as("m1", Role.MEMBER);
        assertThrows(org.springframework.security.access.AccessDeniedException.class, () -> library.cancelAtDesk(r.id(), "m1", null));
    }

    @Test
    void aMembersOwnCancelRecordsWhoCancelled() {
        LoanResponse r = reserve("m1", java);
        as("m1", Role.MEMBER);
        LoanResponse cancelled = library.cancel("m1", r.id());
        assertEquals("m1", cancelled.cancelledBy());
        assertNotNull(cancelled.cancelledAt());
    }

    // ---------- what the desk sees ----------

    @Test
    void reservationsShowHowLongTheyHaveWaitedAndWhetherTheMemberHasABookOverdue() {
        reservedDaysAgo(m1, java, 6);
        reservedDaysAgo(m2, dune, 1);
        overdue(m1, single, 3);
        as("lib", Role.LIBRARIAN);
        List<LoanResponse> waiting = library.allLoans(LoanStatus.RESERVED, null, false, true, null, null);
        assertEquals(List.of("m1", "m2"), waiting.stream().map(LoanResponse::memberUsername).toList(), "longest waiting first");
        assertEquals(6, waiting.get(0).daysWaiting());
        assertTrue(waiting.get(0).memberHasOverdue());
        assertFalse(waiting.get(1).memberHasOverdue());
        assertEquals(0, library.allLoans(LoanStatus.ISSUED, null).get(0).daysWaiting());
    }

    @Test
    void theDeskIsOnlyWarnedNeverBlockedFromIssuingToAMemberWithAnOverdueBook() {
        Loan r = reservedDaysAgo(m1, java, 2);
        overdue(m1, single, 3);
        as("lib", Role.LIBRARIAN);
        assertEquals("ISSUED", library.issue(r.getId(), "lib").status());
    }

    @Test
    void theOverdueListIsLongestOverdueFirstAndTheDashboardUsesTheNewNames() {
        overdue(m1, java, 2);
        overdue(m2, dune, 9);
        reservedDaysAgo(m1, single, 4);
        as("lib", Role.LIBRARIAN);
        List<LoanResponse> late = library.allLoans(LoanStatus.ISSUED, null, true, false, null, null);
        assertEquals(List.of(9L, 2L), late.stream().map(LoanResponse::daysOverdue).toList());
        var d = library.dashboard();
        assertEquals(2, d.overdue());
        assertEquals(1, d.reserved());
        assertEquals(d.finesCollected(), d.finesCharged());
        assertEquals(List.of("m1"), d.oldestWaiting().stream().map(LoanResponse::memberUsername).toList());
        assertEquals(3, d.titles());
        assertEquals(6, d.copies());
        assertEquals(6 - 3, d.available());
    }

    // ---------- the catalogue ----------

    @Test
    void searchTreatsDashesAndWildcardsAsPlainText() {
        as("m1", Role.MEMBER);
        assertEquals(0, library.search("m1", "--", null, false).size(), "a term of dashes matches nothing, not everything");
        assertEquals(1, library.search("m1", "978-0-13-468599", null, false).size(), "an ISBN may be typed with dashes");
        assertEquals(0, library.search("m1", "%", null, false).size());
        assertEquals(2, library.search("m1", null, "technology", false).size(), "category ignores case");
    }

    @Test
    void theCatalogueIsPagedByTitleAndAvailableOnlyIsDecidedInTheDatabase() {
        reserve("m1", single);
        assertEquals(List.of("Dune", "Effective Java"), library.search("m2", null, null, false, 0, 2).stream().map(BookResponse::title).toList());
        assertEquals(1, library.search("m2", null, null, false, 1, 2).size());
        assertEquals(2, library.search("m2", null, null, true).size(), "the one copy of the Pragmatic Programmer is held");
        assertEquals("RESERVED", library.search("m1", "pragmatic", null, false).get(0).myLoanStatus());
        assertThrows(FieldValidationException.class, () -> library.search("m1", null, null, false, 0, 500));
    }

    @Test
    void myLoansCanBeSplitIntoActiveAndHistoryAndPaged() {
        LoanResponse a = reserve("m1", java);
        reserve("m1", dune);
        as("m1", Role.MEMBER);
        library.cancel("m1", a.id());
        assertEquals(1, library.myLoans("m1", null, "active", null, null).size());
        assertEquals(1, library.myLoans("m1", null, "history", 0, 5).size());
        assertEquals(2, library.myLoans("m1", null).size(), "without scope or paging, everything, as before");
        assertThrows(FieldValidationException.class, () -> library.myLoans("m1", null, "soon", null, null));
    }

    // ---------- books ----------

    @Test
    void aCategoryTypedWithAnotherSpellingJoinsTheExistingOne() {
        as("lib", Role.LIBRARIAN);
        BookResponse created = library.createBook(new BookBody("Dune Messiah", "Frank Herbert", "978-0-441-17269-6", "  fiction ", null, 1969, 1));
        assertEquals("Fiction", created.category());
        assertEquals(List.of("Fiction", "Technology"), library.categories());
        assertEquals("Poetry", library.createBook(new BookBody("Odes", "Keats", "9780143039433", "Poetry", null, null, 1)).category());
    }

    @Test
    void anIsbnMustHaveACorrectCheckDigitAndAYearCannotBeInTheFarFuture() {
        as("lib", Role.LIBRARIAN);
        assertEquals("isbn", assertThrows(FieldValidationException.class,
                () -> library.createBook(new BookBody("Bad", "x", "9780441172695", "Fiction", null, null, 1))).getField());
        assertEquals("0306406152", library.createBook(new BookBody("Ten digits", "x", "0-306-40615-2", "Fiction", null, null, 1)).isbn());
        assertEquals("043942089X", library.createBook(new BookBody("Ends in X", "x", "0-439-42089-x", "Fiction", null, null, 1)).isbn());
        assertEquals("publishedYear", assertThrows(FieldValidationException.class,
                () -> library.createBook(new BookBody("Future", "x", "9780306406157", "Fiction", null, LocalDate.now().getYear() + 2, 1))).getField());
        assertNotNull(library.createBook(new BookBody("Next year", "x", "9780306406157", "Fiction", null, LocalDate.now().getYear() + 1, 1)));
    }
}
