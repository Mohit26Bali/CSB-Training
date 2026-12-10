package com.hackathon.referral.service;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.referral.dto.JobRequest;
import com.hackathon.referral.dto.ReferralDetail;
import com.hackathon.referral.dto.ReferralRequest;
import com.hackathon.referral.dto.ReferralResponse;
import com.hackathon.referral.entity.Job;
import com.hackathon.referral.entity.JobStatus;
import com.hackathon.referral.entity.Role;
import com.hackathon.referral.entity.User;
import com.hackathon.referral.exception.BusinessRuleException;
import com.hackathon.referral.exception.ConflictException;
import com.hackathon.referral.exception.FieldValidationException;
import com.hackathon.referral.exception.InvalidStatusException;
import com.hackathon.referral.exception.ResourceNotFoundException;
import com.hackathon.referral.repo.JobRepository;
import com.hackathon.referral.repo.ReferralRepository;
import com.hackathon.referral.repo.UserRepository;

/** Private notes, history, withdrawing, openings, resumes and paging. */
@SpringBootTest
@ActiveProfiles("test")
class ReferralLifecycleTest {

    @Autowired ReferralService service;
    @Autowired JobService jobService;
    @Autowired JobRepository jobs;
    @Autowired ReferralRepository referrals;
    @Autowired UserRepository users;

    Job job;

    @BeforeEach
    void setUp() {
        referrals.deleteAll();
        jobs.deleteAll();
        users.deleteAll();
        users.save(new User("rec", "x", "Recruiter One", Role.RECRUITER));
        users.save(new User("emp1", "x", "Employee One", Role.EMPLOYEE));
        users.save(new User("emp2", "x", "Employee Two", Role.EMPLOYEE));
        job = published("Java Developer");
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static void as(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                username, null, AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    private static void recruiter() {
        as("rec", Role.RECRUITER);
    }

    private Job published(String title) {
        Job j = new Job(title, "Engineering", "Pune", "Great role", List.of("Java", "JavaScript"), "rec");
        j.publish();
        return jobs.save(j);
    }

    private ReferralResponse refer(String employee, Job to, String email) {
        as(employee, Role.EMPLOYEE);
        return service.refer(employee, new ReferralRequest(to.getId(), "Asha", email, null, null, null, true));
    }

    private ReferralResponse move(Long id, String status, String message, String privateNote) {
        recruiter();
        return service.updateStatus(id, "rec", status, message, privateNote);
    }

    @Test
    void privateNotesNeverReachTheReferrerAndNothingIsOverwritten() {
        ReferralResponse r = refer("emp1", job, "a@x.com");
        assertNotNull(r.consentAt());
        move(r.id(), "SCREENING", "Phone screen booked", "Salary talk needed");
        move(r.id(), "INTERVIEW", null, null);

        recruiter();
        ReferralDetail seen = service.anyReferral(r.id());
        assertEquals(List.of("SUBMITTED", "SCREENING", "INTERVIEW"), seen.events().stream().map(e -> e.status()).toList());
        assertEquals("Salary talk needed", seen.events().get(1).privateNote());
        assertEquals("Phone screen booked", seen.events().get(1).message());
        assertEquals("Recruiter One", seen.events().get(1).actorName());

        as("emp1", Role.EMPLOYEE);
        ReferralDetail mine = service.myReferral(r.id(), "emp1");
        assertTrue(mine.events().stream().allMatch(e -> e.privateNote() == null));
        assertEquals("Phone screen booked", mine.events().get(1).message());
        assertEquals(0, mine.otherReferrals().size());
        as("emp2", Role.EMPLOYEE);
        assertThrows(ResourceNotFoundException.class, () -> service.myReferral(r.id(), "emp2"));
    }

    @Test
    void rejectingNeedsAMessage() {
        ReferralResponse r = refer("emp1", job, "a@x.com");
        assertEquals("note", assertThrows(FieldValidationException.class, () -> move(r.id(), "REJECTED", " ", "only private")).getField());
    }

    @Test
    void aWithdrawnReferralCanBeMadeAgainAndTheNewReferrerSeesOnlyTheirPart() {
        ReferralResponse r = refer("emp1", job, "a@x.com");
        as("emp2", Role.EMPLOYEE);
        assertThrows(ResourceNotFoundException.class, () -> service.withdraw(r.id(), null, "emp2"));
        as("emp1", Role.EMPLOYEE);
        assertEquals("WITHDRAWN", service.withdraw(r.id(), "They took another job", "emp1").status());
        assertThrows(InvalidStatusException.class, () -> service.withdraw(r.id(), null, "emp1"));
        assertThrows(InvalidStatusException.class, () -> move(r.id(), "SCREENING", null, null));

        ReferralResponse again = refer("emp2", job, "A@x.com");
        assertEquals(r.id(), again.id());
        assertEquals("SUBMITTED", again.status());
        assertEquals("emp2", again.referrerUsername());
        assertEquals(1, service.myReferral(again.id(), "emp2").events().size());
        recruiter();
        assertEquals(3, service.anyReferral(again.id()).events().size());
    }

    @Test
    void aRejectedCandidateCannotBeReferredForThatJobAgainAndOtherJobsAreShownToRecruiters() {
        ReferralResponse r = refer("emp1", job, "a@x.com");
        move(r.id(), "REJECTED", "Not this time", null);
        assertThrows(ConflictException.class, () -> refer("emp1", job, "a@x.com"));
        Job other = published("QA");
        ReferralResponse elsewhere = refer("emp2", other, "a@x.com");
        recruiter();
        assertEquals("Java Developer", service.anyReferral(elsewhere.id()).otherReferrals().get(0).jobTitle());
    }

    @Test
    void theJobClosesWhenItsOpeningsAreFilled() {
        recruiter();
        jobService.update(job.getId(), new JobRequest("Java Developer", "Engineering", "Pune", "Great role", List.of("Java"), 2));
        ReferralResponse a = refer("emp1", job, "a@x.com");
        ReferralResponse b = refer("emp1", job, "b@x.com");
        ReferralResponse c = refer("emp1", job, "c@x.com");
        for (ReferralResponse r : List.of(a, b, c)) {
            move(r.id(), "SCREENING", null, null);
            move(r.id(), "INTERVIEW", null, null);
        }
        move(a.id(), "SELECTED", null, null);
        assertEquals(JobStatus.PUBLISHED, jobs.findById(job.getId()).orElseThrow().getStatus());
        move(b.id(), "SELECTED", null, null);
        assertEquals(JobStatus.CLOSED, jobs.findById(job.getId()).orElseThrow().getStatus());
        assertThrows(ConflictException.class, () -> move(c.id(), "SELECTED", null, null));
        assertThrows(BusinessRuleException.class, () -> refer("emp1", job, "d@x.com"));
        recruiter();
        assertThrows(InvalidStatusException.class, () -> jobService.publish(job.getId()));
        assertEquals("openings", assertThrows(FieldValidationException.class, () -> jobService.update(job.getId(),
                new JobRequest("Java Developer", "Engineering", "Pune", "Great role", List.of("Java"), 1))).getField());
        assertEquals(2, jobService.listAll(JobStatus.CLOSED).get(0).hired());
    }

    @Test
    void aResumeMustBeAPdfAndOnlyItsOwnerAndRecruitersReadIt() {
        ReferralResponse r = refer("emp1", job, "a@x.com");
        byte[] pdf = "%PDF-1.7 test".getBytes(StandardCharsets.US_ASCII);
        assertEquals("file", assertThrows(FieldValidationException.class,
                () -> service.uploadResume(r.id(), "emp1", "cv.pdf", "MZ not a pdf".getBytes(StandardCharsets.US_ASCII))).getField());
        assertEquals("file", assertThrows(FieldValidationException.class,
                () -> service.uploadResume(r.id(), "emp1", "cv.pdf", new byte[ReferralService.MAX_RESUME_BYTES + 1])).getField());
        assertEquals("Asha_CV.pdf", service.uploadResume(r.id(), "emp1", "Asha/CV.docx", pdf).resumeFile());
        service.uploadResume(r.id(), "emp1", "new.pdf", pdf);
        assertArrayEquals(pdf, service.myResume(r.id(), "emp1").data());
        recruiter();
        assertEquals("new.pdf", service.anyResume(r.id()).fileName());
        as("emp2", Role.EMPLOYEE);
        assertThrows(ResourceNotFoundException.class, () -> service.myResume(r.id(), "emp2"));
    }

    @Test
    void listsArePagedSearchedByNumberAndSkillsMatchWhole() {
        ReferralResponse first = refer("emp1", job, "a@x.com");
        refer("emp1", job, "b@x.com");
        refer("emp1", job, "c@x.com");
        assertEquals(2, service.myReferrals("emp1", null, null, 0, 2).size());
        assertEquals(1, service.myReferrals("emp1", null, null, 1, 2).size());
        assertEquals(first.id(), service.myReferrals("emp1", null, first.number(), null, null).get(0).id());
        assertEquals(0, service.myReferrals("emp1", null, "100%", null, null).size());
        assertEquals(3, service.mySummary("emp1").stream().filter(s -> s.status().equals("SUBMITTED")).findFirst().orElseThrow().count());
        assertEquals(1, jobService.listOpen(null, "java").size());
        assertEquals(0, jobService.listOpen(null, "script").size());
        assertEquals(1, jobService.listOpen("script", null).size());
        recruiter();
        assertEquals(1, jobService.listAll(null, null, 0, 1).size());
    }

    @Test
    void skillsThatDoNotFitAreReportedOnTheirField() {
        recruiter();
        List<String> many = java.util.stream.IntStream.range(0, 12).mapToObj(i -> "skill-" + i + "-".repeat(22)).toList();
        assertEquals("skills", assertThrows(FieldValidationException.class,
                () -> jobService.create(new JobRequest("T", "D", "L", "X", many), "rec")).getField());
        assertNull(jobs.findById(-1L).orElse(null));
    }

    /** Runs the two jobs at once and returns how many succeeded; a refusal is the only expected failure. */
    private static int race(Runnable first, Runnable second) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            int won = 0;
            for (Future<Boolean> f : pool.invokeAll(List.of(attempt(first), attempt(second)))) {
                won += f.get() ? 1 : 0;
            }
            return won;
        } finally {
            pool.shutdownNow();
        }
    }

    private static Callable<Boolean> attempt(Runnable run) {
        return () -> {
            try {
                run.run();
                return true;
            } catch (InvalidStatusException | ConflictException | BusinessRuleException refused) {
                return false;
            } finally {
                SecurityContextHolder.clearContext();
            }
        };
    }

    @Test
    void twoSelectionsCannotBothTakeTheLastOpening() throws Exception {
        ReferralResponse a = refer("emp1", job, "a@x.com");
        ReferralResponse b = refer("emp1", job, "b@x.com");
        for (ReferralResponse r : List.of(a, b)) {
            move(r.id(), "SCREENING", null, null);
            move(r.id(), "INTERVIEW", null, null);
        }
        assertEquals(1, race(() -> move(a.id(), "SELECTED", null, null), () -> move(b.id(), "SELECTED", null, null)));
    }

    @Test
    void closingAndReferringAtOnceNeverLeavesAReferralDatedAfterTheClose() throws Exception {
        for (int i = 0; i < 6; i++) {
            Job j = published("Race " + i);
            String email = "r" + i + "@x.com";
            int won = race(() -> {
                recruiter();
                jobService.close(j.getId());
            }, () -> refer("emp1", j, email));
            long stored = referrals.countByJob(j);
            assertEquals(won - 1, stored, "the referral exists only if it was accepted");
        }
    }
}
