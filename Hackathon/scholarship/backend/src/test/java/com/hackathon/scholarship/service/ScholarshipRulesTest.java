package com.hackathon.scholarship.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.scholarship.dto.ApplicationRequest;
import com.hackathon.scholarship.dto.ApplicationResponse;
import com.hackathon.scholarship.dto.ProgramRequest;
import com.hackathon.scholarship.dto.ProgramResponse;
import com.hackathon.scholarship.dto.ProgramStats;
import com.hackathon.scholarship.dto.Statistics;
import com.hackathon.scholarship.entity.ApplicationStatus;
import com.hackathon.scholarship.entity.Role;
import com.hackathon.scholarship.entity.ScholarshipProgram;
import com.hackathon.scholarship.entity.User;
import com.hackathon.scholarship.exception.BusinessRuleException;
import com.hackathon.scholarship.exception.ConflictException;
import com.hackathon.scholarship.exception.FieldValidationException;
import com.hackathon.scholarship.exception.ForbiddenActionException;
import com.hackathon.scholarship.exception.InvalidStatusException;
import com.hackathon.scholarship.exception.ResourceNotFoundException;
import com.hackathon.scholarship.repo.ApplicationRepository;
import com.hackathon.scholarship.repo.ScholarshipProgramRepository;
import com.hackathon.scholarship.repo.UserRepository;

/** The rules added in the Scholarship hardening: recorded awards, locked criteria, award limits, withdrawals, sorting and paging. */
@SpringBootTest
@ActiveProfiles("test")
class ScholarshipRulesTest {

    @Autowired ApplicationService applications;
    @Autowired ProgramService programService;
    @Autowired ScholarshipProgramRepository programs;
    @Autowired ApplicationRepository applicationRepo;
    @Autowired UserRepository users;

    ScholarshipProgram merit; // min CGPA 8.0, ceiling 1,000,000, 50,000, three awards

    @BeforeEach
    void setUp() {
        applicationRepo.deleteAll();
        programs.deleteAll();
        users.deleteAll();
        users.save(new User("admin", "x", "Admin One", Role.SCHOLARSHIP_ADMIN));
        IntStream.rangeClosed(1, 6).forEach(i -> users.save(new User("stu" + i, "x", "Student " + i, Role.STUDENT)));
        merit = new ScholarshipProgram("Merit", "Top grades", new BigDecimal("50000"), LocalDate.now().plusDays(10), new BigDecimal("8.00"), new BigDecimal("1000000"));
        merit.setAwards(3);
        merit = programs.save(merit);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    static void loginAs(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, null, AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    ApplicationResponse apply(String student, ScholarshipProgram p, String gpa, String income) {
        loginAs(student, Role.STUDENT);
        return applications.apply(student, new ApplicationRequest(p.getId(), new BigDecimal(gpa), new BigDecimal(income), "B.Tech CS", 2, "I need support"));
    }

    ApplicationResponse approve(ApplicationResponse a) {
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        return applications.approve(a.id(), "admin", "Well deserved");
    }

    ProgramRequest edit(ScholarshipProgram p, String amount, String minGpa, String ceiling, Integer awards) {
        return new ProgramRequest(p.getName(), p.getDescription(), new BigDecimal(amount), p.getDeadline(), new BigDecimal(minGpa), new BigDecimal(ceiling), true, awards);
    }

    // ---------- the award is recorded ----------

    @Test
    void anApprovalRecordsWhatWasPromisedAndLaterEditsDoNotRewriteIt() {
        ApplicationResponse approved = approve(apply("stu1", merit, "9.0", "100000"));
        assertEquals(0, new BigDecimal("50000").compareTo(approved.awardedAmount()));
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        programService.update(merit.getId(), edit(merit, "150000", "8.00", "1000000", 3)); // the amount changes: that is allowed
        Statistics s = applications.statistics();
        assertEquals(0, new BigDecimal("50000").compareTo(s.totalAwarded()), "tripling the amount must not change what was awarded");
        approve(apply("stu2", merit, "9.1", "100000"));
        assertEquals(0, new BigDecimal("200000").compareTo(applications.statistics().totalAwarded())); // 50,000 then 150,000
        assertEquals("200000", applications.statistics().byProgram().get(0).awardedAmount().stripTrailingZeros().toPlainString());
    }

    @Test
    void aRejectionRecordsNoAward() {
        ApplicationResponse a = apply("stu1", merit, "9.0", "100000");
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        assertNull(applications.reject(a.id(), "admin", "Not this round").awardedAmount());
    }

    // ---------- the criteria are locked ----------

    @Test
    void theCriteriaAreLockedOnceAnyoneHasAppliedButEverythingElseCanChange() {
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        // before anyone applies the criteria can change
        assertEquals(0, new BigDecimal("7.50").compareTo(programService.update(merit.getId(), edit(merit, "50000", "7.50", "1000000", 3)).minGpa()));
        assertFalse(programService.listAll().get(0).criteriaLocked());
        apply("stu1", merit, "9.0", "100000");
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        FieldValidationException gpa = assertThrows(FieldValidationException.class, () -> programService.update(merit.getId(), edit(merit, "50000", "9.50", "1000000", 3)));
        assertEquals("minGpa", gpa.getField());
        assertTrue(gpa.getMessage().contains("1 application was scored under it"));
        FieldValidationException income = assertThrows(FieldValidationException.class, () -> programService.update(merit.getId(), edit(merit, "50000", "7.50", "1000", 3)));
        assertEquals("maxFamilyIncome", income.getField());
        // the same criteria with a new amount, deadline and awards are fine
        ProgramRequest later = new ProgramRequest("Merit renamed", "New text", new BigDecimal("60000"), merit.getDeadline().plusDays(5), new BigDecimal("7.50"), new BigDecimal("1000000"), true, 5);
        ProgramResponse updated = programService.update(merit.getId(), later);
        assertEquals("Merit renamed", updated.name());
        assertEquals(5, updated.awards());
        assertTrue(updated.criteriaLocked());
        assertTrue(programService.listAll().get(0).criteriaLocked());
    }

    @Test
    void anApplicationKeepsTheScoreItWasGivenWhenItWasSubmitted() {
        ApplicationResponse a = apply("stu1", merit, "9.0", "100000");
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        assertTrue(applications.list(null, null, null).get(0).meetsCriteria());
        assertEquals(a.eligibilityScore(), applications.list(null, null, null).get(0).eligibilityScore());
    }

    // ---------- the number of awards ----------

    @Test
    void approvingBeyondTheNumberOfAwardsIsRefused() {
        List<ApplicationResponse> all = IntStream.rangeClosed(1, 4).mapToObj(i -> apply("stu" + i, merit, "9." + i, "100000")).toList();
        approve(all.get(0));
        approve(all.get(1));
        ProgramResponse mid = programService.listActive("stu1").get(0);
        assertEquals(1, mid.awardsLeft());
        approve(all.get(2));
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        ConflictException full = assertThrows(ConflictException.class, () -> applications.approve(all.get(3).id(), "admin", "One more"));
        assertTrue(full.getMessage().contains("All 3 awards"));
        // rejecting is always possible, and the refused application is still waiting
        assertEquals("REJECTED", applications.reject(all.get(3).id(), "admin", "No place left").status());
        assertEquals(0, programService.listActive("stu1").get(0).awardsLeft());
    }

    @Test
    void aProgrammeWithoutALimitHasNoAwardsLeftFigure() {
        ScholarshipProgram open = programs.save(new ScholarshipProgram("Open", null, new BigDecimal("1000"), LocalDate.now().plusDays(5), new BigDecimal("5.00"), new BigDecimal("1000000")));
        approve(apply("stu1", open, "9.0", "1"));
        approve(apply("stu2", open, "9.0", "1"));
        loginAs("stu1", Role.STUDENT);
        ProgramResponse r = programService.listActive("stu1").stream().filter(p -> p.name().equals("Open")).findFirst().orElseThrow();
        assertNull(r.awards());
        assertNull(r.awardsLeft());
    }

    @Test
    void theNumberOfAwardsCannotGoBelowTheAwardsGiven() {
        approve(apply("stu1", merit, "9.0", "100000"));
        approve(apply("stu2", merit, "9.1", "100000"));
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        FieldValidationException ex = assertThrows(FieldValidationException.class, () -> programService.update(merit.getId(), edit(merit, "50000", "8.00", "1000000", 1)));
        assertEquals("awards", ex.getField());
        assertEquals(2, programService.update(merit.getId(), edit(merit, "50000", "8.00", "1000000", 2)).awards());
        assertNull(programService.update(merit.getId(), edit(merit, "50000", "8.00", "1000000", null)).awards()); // no limit again
    }

    @Test
    void twoAdminsApprovingTheLastAwardAtOnceGiveItOnlyOnce() throws Exception {
        merit.setAwards(1);
        programs.save(merit);
        ApplicationResponse one = apply("stu1", merit, "9.0", "100000");
        ApplicationResponse two = apply("stu2", merit, "9.1", "100000");
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Boolean> x = pool.submit(() -> tryApprove(one));
            Future<Boolean> y = pool.submit(() -> tryApprove(two));
            assertEquals(1, (x.get() ? 1 : 0) + (y.get() ? 1 : 0));
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, applicationRepo.countByProgramAndStatus(programs.findById(merit.getId()).orElseThrow(), ApplicationStatus.APPROVED));
    }

    private boolean tryApprove(ApplicationResponse a) {
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        try {
            applications.approve(a.id(), "admin", "ok");
            return true;
        } catch (ConflictException ex) {
            return false;
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    // ---------- approving below the criteria ----------

    @Test
    void approvingBelowTheCriteriaIsAllowedAndFlagged() {
        ApplicationResponse low = apply("stu1", merit, "6.0", "100000"); // below the 8.0 minimum
        assertFalse(low.meetsCriteria());
        ApplicationResponse approved = approve(low);
        assertTrue(approved.belowCriteria());
        assertEquals("APPROVED", approved.status());
        assertFalse(approve(apply("stu2", merit, "9.0", "100000")).belowCriteria());
    }

    // ---------- withdrawing and applying again ----------

    @Test
    void aStudentWithdrawsAWaitingApplicationAndMayApplyAgainWhileOpen() {
        ApplicationResponse first = apply("stu1", merit, "9.0", "100000");
        loginAs("stu1", Role.STUDENT);
        ApplicationResponse withdrawn = applications.withdraw("stu1", first.id(), "  Wrong income  ");
        assertEquals("WITHDRAWN", withdrawn.status());
        assertEquals("Wrong income", withdrawn.withdrawReason());
        assertNotNull(withdrawn.withdrawnAt());
        assertEquals(1, withdrawn.withdrawals());
        // counted apart from the live applications
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        Statistics s = applications.statistics();
        assertEquals(0, s.totalApplications());
        assertEquals(1, s.withdrawn());
        // applying again reuses the row, with the new details and a fresh score
        ApplicationResponse again = apply("stu1", merit, "9.5", "50000");
        assertEquals(first.id(), again.id());
        assertEquals("SUBMITTED", again.status());
        assertEquals(0, new BigDecimal("9.50").compareTo(again.gpa()));
        assertNull(again.withdrawnAt());
        assertEquals(1, again.withdrawals()); // the history of having withdrawn once is kept
        assertEquals(1, applicationRepo.count());
        assertThrows(ConflictException.class, () -> apply("stu1", merit, "9.5", "50000")); // now waiting again
    }

    @Test
    void withdrawingFollowsTheRules() {
        ApplicationResponse a = apply("stu1", merit, "9.0", "100000");
        loginAs("stu2", Role.STUDENT);
        assertThrows(ForbiddenActionException.class, () -> applications.withdraw("stu2", a.id(), null));
        assertThrows(ResourceNotFoundException.class, () -> applications.withdraw("stu2", 999_999L, null));
        approve(a);
        loginAs("stu1", Role.STUDENT);
        assertThrows(InvalidStatusException.class, () -> applications.withdraw("stu1", a.id(), null)); // already decided
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        assertThrows(org.springframework.security.access.AccessDeniedException.class, () -> applications.withdraw("admin", a.id(), null));
    }

    @Test
    void aWithdrawnStudentCannotApplyAgainAfterTheDeadline() {
        ScholarshipProgram ending = programs.save(new ScholarshipProgram("Ending", null, new BigDecimal("1000"), LocalDate.now(), new BigDecimal("5.00"), new BigDecimal("1000000")));
        ApplicationResponse a = apply("stu1", ending, "9.0", "1");
        loginAs("stu1", Role.STUDENT);
        applications.withdraw("stu1", a.id(), null);
        ending.update("Ending", null, new BigDecimal("1000"), LocalDate.now().minusDays(1), new BigDecimal("5.00"), new BigDecimal("1000000"), true);
        programs.save(ending);
        assertThrows(BusinessRuleException.class, () -> apply("stu1", ending, "9.0", "1"));
    }

    @Test
    void aStudentSeesTheirOwnStatusOnEachScholarship() {
        ScholarshipProgram other = programs.save(new ScholarshipProgram("Other", null, new BigDecimal("1000"), LocalDate.now().plusDays(5), new BigDecimal("5.00"), new BigDecimal("1000000")));
        ApplicationResponse a = apply("stu1", merit, "9.0", "100000");
        List<ProgramResponse> list = programService.listActive("stu1");
        assertEquals("SUBMITTED", list.stream().filter(p -> p.name().equals("Merit")).findFirst().orElseThrow().myStatus());
        assertEquals(a.id(), list.stream().filter(p -> p.name().equals("Merit")).findFirst().orElseThrow().myApplicationId());
        assertNull(list.stream().filter(p -> p.name().equals("Other")).findFirst().orElseThrow().myStatus());
        assertTrue(programService.listActive("stu2").stream().allMatch(p -> p.myStatus() == null));
        assertNotNull(other);
    }

    // ---------- new scholarships ----------

    @Test
    void aNewScholarshipCannotHaveAPastDeadlineButTodayIsFine() {
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        FieldValidationException past = assertThrows(FieldValidationException.class,
                () -> programService.create(new ProgramRequest("Old", null, new BigDecimal("100"), LocalDate.now().minusDays(1), new BigDecimal("5"), new BigDecimal("100000"), true, null)));
        assertEquals("deadline", past.getField());
        assertTrue(programService.create(new ProgramRequest("Today", null, new BigDecimal("100"), LocalDate.now(), new BigDecimal("5"), new BigDecimal("100000"), true, 4)).open());
    }

    // ---------- lists: sort, search, paging ----------

    @Test
    void theAdminListSortsByScoreOldestAndNewest() {
        ApplicationResponse low = apply("stu1", merit, "8.1", "900000");
        ApplicationResponse high = apply("stu2", merit, "9.9", "10000");
        ApplicationResponse mid = apply("stu3", merit, "9.0", "400000");
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        assertEquals(List.of(high.id(), mid.id(), low.id()), ids(applications.list(null, null, null, "score", null, null)));
        assertEquals(List.of(low.id(), high.id(), mid.id()), ids(applications.list(null, null, null, "oldest", null, null)));
        assertEquals(List.of(mid.id(), high.id(), low.id()), ids(applications.list(null, null, null, null, null, null)));
        assertEquals(List.of(mid.id(), high.id(), low.id()), ids(applications.list(null, null, null, "newest", null, null)));
        assertThrows(FieldValidationException.class, () -> applications.list(null, null, null, "random", null, null));
    }

    private static List<Long> ids(List<ApplicationResponse> list) {
        return list.stream().map(ApplicationResponse::id).toList();
    }

    @Test
    void theAdminListPagesAndSearchesInSql() {
        for (int i = 1; i <= 5; i++) {
            apply("stu" + i, merit, "9." + i, "100000");
        }
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        assertEquals(5, applications.list(null, null, null).size());
        assertEquals(2, applications.list(null, null, null, "score", 1, 2).size());
        // 9.4 and 9.3 both round to 92: a tie goes to whoever applied first (stu3)
        assertEquals(List.of("stu5", "stu3"), applications.list(null, null, null, "score", 0, 2).stream().map(ApplicationResponse::studentUsername).toList());
        assertEquals(1, applications.list(null, null, "student 3", null, null, null).size());
        assertEquals(5, applications.list(null, null, "merit", null, null, null).size()); // the scholarship's name
        assertEquals(5, applications.list(null, null, "b.tech", null, null, null).size()); // the course
        assertTrue(applications.list(null, null, "%", null, null, null).isEmpty()); // "%" is text, not a wildcard
        assertEquals(5, applications.list(null, null, "  ", null, null, null).size());
        assertThrows(FieldValidationException.class, () -> applications.list(null, null, null, null, 0, 101));
        assertThrows(FieldValidationException.class, () -> applications.list(null, null, null, null, -1, 5));
    }

    @Test
    void myApplicationsArePagedNewestFirst() {
        ScholarshipProgram second = programs.save(new ScholarshipProgram("Second", null, new BigDecimal("1000"), LocalDate.now().plusDays(5), new BigDecimal("5.00"), new BigDecimal("1000000")));
        ApplicationResponse a = apply("stu1", merit, "9.0", "100000");
        ApplicationResponse b = apply("stu1", second, "9.0", "100000");
        loginAs("stu1", Role.STUDENT);
        assertEquals(List.of(b.id(), a.id()), ids(applications.myApplications("stu1")));
        assertEquals(List.of(a.id()), ids(applications.myApplications("stu1", 1, 1)));
    }

    @Test
    void statisticsReportTheOldestWaitingApplicationAndPerProgrammeAwards() {
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        assertNull(applications.statistics().oldestWaitingAt());
        ApplicationResponse a = apply("stu1", merit, "9.0", "100000");
        apply("stu2", merit, "9.1", "100000");
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        Statistics s = applications.statistics();
        assertNotNull(s.oldestWaitingAt());
        ProgramStats p = s.byProgram().get(0);
        assertEquals(2, p.total());
        assertEquals(3, p.awards());
        approve(a);
        loginAs("admin", Role.SCHOLARSHIP_ADMIN);
        assertEquals(1, applications.statistics().byProgram().get(0).approved());
    }
}
