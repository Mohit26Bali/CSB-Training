package com.hackathon.leave.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.Month;
import java.time.temporal.TemporalAdjusters;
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

import com.hackathon.leave.dto.LeaveResponse;
import com.hackathon.leave.dto.LeaveSubmission;
import com.hackathon.leave.entity.Role;
import com.hackathon.leave.entity.User;
import com.hackathon.leave.exception.FieldValidationException;
import com.hackathon.leave.repo.LeaveBalanceRepository;
import com.hackathon.leave.repo.LeaveRequestRepository;
import com.hackathon.leave.repo.UserRepository;

@SpringBootTest
@ActiveProfiles("test")
class ReviewAndPagingTest {

    @Autowired LeaveService service;
    @Autowired LeaveRequestRepository requests;
    @Autowired LeaveBalanceRepository balances;
    @Autowired UserRepository users;

    static final int YEAR = LocalDate.now().getYear();
    /** The first Monday of March of next year: always inside the window, never already started. */
    static final LocalDate M = LocalDate.of(YEAR + 1, Month.MARCH, 1).with(TemporalAdjusters.firstInMonth(DayOfWeek.MONDAY));

    @BeforeEach
    void setUp() {
        requests.deleteAll();
        balances.deleteAll();
        users.deleteAll();
        users.save(new User("mgr", "x", "Manager One", Role.MANAGER));
        users.save(new User("emp1", "x", "Employee One", Role.EMPLOYEE));
        users.save(new User("emp2", "x", "Employee Two", Role.EMPLOYEE));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static void as(String username) {
        String role = username.startsWith("mgr") ? "ROLE_MANAGER" : "ROLE_EMPLOYEE";
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, null, AuthorityUtils.createAuthorityList(role)));
    }

    private LeaveResponse submit(String who, String type, LocalDate from, LocalDate to, String reason) {
        as(who);
        return service.submit(who, new LeaveSubmission(type, from, to, reason));
    }

    @Test
    void onlyLastYearToNextYearCanBeRequested() {
        for (int year : new int[] { YEAR - 2, YEAR + 2 }) {
            LocalDate monday = LocalDate.of(year, Month.MARCH, 1).with(TemporalAdjusters.firstInMonth(DayOfWeek.MONDAY));
            assertEquals("startDate", assertThrows(FieldValidationException.class,
                    () -> submit("emp1", "ANNUAL", monday, monday, "Trip")).getField());
        }
        for (int year : new int[] { YEAR - 1, YEAR + 1 }) {
            LocalDate monday = LocalDate.of(year, Month.MARCH, 1).with(TemporalAdjusters.firstInMonth(DayOfWeek.MONDAY));
            assertEquals("PENDING", submit("emp1", "ANNUAL", monday, monday, "Trip").status());
        }
    }

    @Test
    void aPendingRequestTellsTheManagerWhatIsLeftAndWhoElseIsAway() {
        LeaveResponse other = submit("emp2", "ANNUAL", M.plusDays(1), M.plusDays(2), "Wedding");
        as("mgr");
        service.approve(other.id(), "mgr", null);
        LeaveResponse mine = submit("emp1", "ANNUAL", M, M.plusDays(2), "Trip");

        as("mgr");
        LeaveResponse pending = service.allLeave(null, null, "Employee One").get(0);
        assertEquals(mine.id(), pending.id());
        assertEquals(18, pending.review().remaining());
        assertEquals(15, pending.review().remainingAfter());
        assertEquals(List.of("Employee Two"), pending.review().alsoAway().stream().map(a -> a.employeeName()).toList());
        LeaveResponse decided = service.allLeave(null, null, "Employee Two").get(0);
        assertNull(decided.review(), "only pending requests need it");
        assertEquals("Manager One", decided.decidedByName());
    }

    @Test
    void anUnlimitedTypeHasNoRemainingDays() {
        submit("emp1", "UNPAID", M, M, "Personal");
        as("mgr");
        LeaveResponse pending = service.allLeave(null, null, null).get(0);
        assertNull(pending.review().remaining());
        assertNull(pending.review().remainingAfter());
    }

    @Test
    void listsArePagedInTheDatabaseAndSearchTreatsWildcardsAsText() {
        for (int week = 0; week < 5; week++) {
            submit("emp1", "ANNUAL", M.plusWeeks(week), M.plusWeeks(week), week == 3 ? "100% remote_week" : "Trip " + week);
        }
        as("emp1");
        List<LeaveResponse> first = service.myLeave("emp1", null, null, 0, 2);
        assertEquals(List.of(M.plusWeeks(4), M.plusWeeks(3)), first.stream().map(LeaveResponse::startDate).toList());
        assertEquals(1, service.myLeave("emp1", null, null, 2, 2).size());
        assertEquals(5, service.myLeave("emp1", null, null).size(), "without page and size, everything, as before");
        assertThrows(FieldValidationException.class, () -> service.myLeave("emp1", null, null, 0, 500));
        assertThrows(FieldValidationException.class, () -> service.myLeave("emp1", null, null, -1, 5));

        as("mgr");
        assertEquals(1, service.allLeave(null, null, "100%", 0, 10).size());
        assertEquals(1, service.allLeave(null, null, "remote_w", 0, 10).size());
        assertEquals(0, service.allLeave(null, null, "remote%w", 0, 10).size());
        assertEquals(5, service.allLeave(null, "annual", "EMPLOYEE ONE").size());
    }

    @Test
    void cancellingRecordsWhoAndWhenAndKeepsTheEarlierApproval() {
        LeaveResponse r = submit("emp1", "ANNUAL", M, M, "Trip");
        as("mgr");
        service.approve(r.id(), "mgr", null);
        as("emp1");
        LeaveResponse cancelled = service.cancel("emp1", r.id());
        assertEquals("emp1", cancelled.cancelledBy());
        assertNotNull(cancelled.cancelledAt());
        assertEquals("mgr", cancelled.decidedBy());
    }

    @Test
    void theWaitingCountLeavesOutTheManagersOwnRequest() {
        submit("emp1", "ANNUAL", M, M, "Trip");
        submit("mgr", "ANNUAL", M, M, "Trip");
        as("mgr");
        assertEquals(1, service.pendingSummary("mgr").pending());
    }
}
