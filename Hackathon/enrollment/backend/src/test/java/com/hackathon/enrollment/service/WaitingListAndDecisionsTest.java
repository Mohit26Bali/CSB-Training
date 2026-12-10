package com.hackathon.enrollment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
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

import com.hackathon.enrollment.dto.CourseRequest;
import com.hackathon.enrollment.dto.EnrollmentResponse;
import com.hackathon.enrollment.entity.Course;
import com.hackathon.enrollment.entity.EnrollmentStatus;
import com.hackathon.enrollment.entity.Role;
import com.hackathon.enrollment.entity.User;
import com.hackathon.enrollment.exception.BusinessRuleException;
import com.hackathon.enrollment.exception.CourseFullException;
import com.hackathon.enrollment.exception.DuplicateEnrollmentException;
import com.hackathon.enrollment.exception.FieldValidationException;
import com.hackathon.enrollment.exception.InvalidStatusException;
import com.hackathon.enrollment.exception.ResourceNotFoundException;
import com.hackathon.enrollment.repo.CourseRepository;
import com.hackathon.enrollment.repo.EnrollmentEventRepository;
import com.hackathon.enrollment.repo.EnrollmentRepository;
import com.hackathon.enrollment.repo.UserRepository;

/** Dates, the waiting list, giving up seats, reasons, closing, completion, direct enrollment, history and paging. */
@SpringBootTest
@ActiveProfiles("test")
class WaitingListAndDecisionsTest {

    @Autowired EnrollmentService service;
    @Autowired CourseService courseService;
    @Autowired CourseRepository courses;
    @Autowired EnrollmentRepository enrollments;
    @Autowired EnrollmentEventRepository events;
    @Autowired UserRepository users;

    @BeforeEach
    void setUp() {
        events.deleteAll();
        enrollments.deleteAll();
        courses.deleteAll();
        users.deleteAll();
        users.save(new User("admin", "x", "Admin", Role.ADMIN));
        IntStream.rangeClosed(1, 6).forEach(i -> users.save(new User("emp" + i, "x", "Employee " + i, Role.EMPLOYEE)));
        admin();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    static void login(String username, String role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, null,
                AuthorityUtils.createAuthorityList("ROLE_" + role)));
    }

    static void admin() {
        login("admin", "ADMIN");
    }

    Course course(String title, int capacity) {
        return courses.save(new Course(title, "d", "Cat", capacity));
    }

    EnrollmentResponse ask(String who, Course c) {
        login(who, "EMPLOYEE");
        try {
            return service.requestEnrollment(who, c.getId());
        } finally {
            admin();
        }
    }

    void cancel(String who, Long id) {
        login(who, "EMPLOYEE");
        try {
            service.cancel(who, id);
        } finally {
            admin();
        }
    }

    EnrollmentResponse seat(String who, Course c) {
        return service.approve(ask(who, c).getId(), "admin");
    }

    EnrollmentStatus statusOf(Long id) {
        return enrollments.findById(id).orElseThrow().getStatus();
    }

    @Test
    void aFullCourseQueuesInOrderAndAFreedSeatGoesToTheFirst() {
        Course c = course("One seat", 1);
        EnrollmentResponse first = seat("emp1", c);
        EnrollmentResponse second = ask("emp2", c);
        EnrollmentResponse third = ask("emp3", c);
        assertEquals(EnrollmentStatus.WAITLISTED, second.getStatus());
        assertEquals(1L, second.getWaitlistPosition());
        assertEquals(2L, third.getWaitlistPosition());
        assertThrows(InvalidStatusException.class, () -> service.approve(second.getId(), "admin"));
        cancel("emp1", first.getId());
        assertEquals(EnrollmentStatus.CANCELLED, statusOf(first.getId()));
        assertEquals(EnrollmentStatus.PENDING, statusOf(second.getId()));
        assertEquals(EnrollmentStatus.WAITLISTED, statusOf(third.getId()));
        // a newcomer does not jump the queue while someone is waiting
        assertEquals(EnrollmentStatus.WAITLISTED, ask("emp4", c).getStatus());
    }

    @Test
    void raisingCapacityPromotesOnlyIntoSeatsNobodyIsAskingFor() {
        Course c = course("Grow", 1);
        seat("emp1", c);
        EnrollmentResponse a = ask("emp2", c);
        EnrollmentResponse b = ask("emp3", c);
        courseService.updateCourse(c.getId(), request("Grow", 2, null, null));
        assertEquals(EnrollmentStatus.PENDING, statusOf(a.getId()));
        assertEquals(EnrollmentStatus.WAITLISTED, statusOf(b.getId()));
    }

    @Test
    void anAdminRemovesWithAReasonAndTheEmployeeMayAskAgain() {
        Course c = course("Remove", 1);
        EnrollmentResponse e = seat("emp1", c);
        assertThrows(FieldValidationException.class, () -> service.remove(e.getId(), "admin", " "));
        EnrollmentResponse removed = service.remove(e.getId(), "admin", "Moved teams");
        assertEquals(EnrollmentStatus.CANCELLED, removed.getStatus());
        assertEquals("Moved teams", removed.getReason());
        EnrollmentResponse again = ask("emp1", c);
        assertEquals(e.getId(), again.getId());
        assertEquals(EnrollmentStatus.PENDING, again.getStatus());
        assertNull(again.getReason());
        assertThrows(DuplicateEnrollmentException.class, () -> ask("emp1", c));
        List<String> history = service.history(e.getId(), "admin", true).stream().map(h -> h.status()).toList();
        assertEquals(List.of("PENDING", "APPROVED", "CANCELLED", "PENDING"), history);
    }

    @Test
    void aRejectionNeedsAReasonThatTheEmployeeCanRead() {
        Course c = course("Reason", 3);
        EnrollmentResponse e = ask("emp1", c);
        assertThrows(FieldValidationException.class, () -> service.reject(e.getId(), "admin", null));
        service.reject(e.getId(), "admin", "Budget");
        login("emp1", "EMPLOYEE");
        assertEquals("Budget", service.getMyEnrollments("emp1").get(0).getReason());
        assertThrows(ResourceNotFoundException.class, () -> {
            login("emp2", "EMPLOYEE");
            service.history(e.getId(), "emp2", false);
        });
        assertEquals(EnrollmentStatus.PENDING, ask("emp1", c).getStatus());
    }

    @Test
    void datesCloseRequestsAndTheDeadlineMustComeBeforeTheStart() {
        LocalDate today = LocalDate.now();
        Course started = course("Started", 3);
        started.setStartDate(today);
        courses.save(started);
        assertThrows(BusinessRuleException.class, () -> ask("emp1", started));
        Course late = course("Late", 3);
        late.setEnrollmentDeadline(today.minusDays(1));
        courses.save(late);
        assertThrows(BusinessRuleException.class, () -> ask("emp1", late));
        Course lastDay = course("Last day", 3);
        lastDay.setEnrollmentDeadline(today);
        courses.save(lastDay);
        assertEquals(EnrollmentStatus.PENDING, ask("emp1", lastDay).getStatus());
        assertThrows(FieldValidationException.class,
                () -> courseService.createCourse(request("Bad dates", 3, today.plusDays(5), today.plusDays(6))));
        assertFalse(courseService.getActiveCourses("late", null).get(0).isOpen());
    }

    @Test
    void aSeatCannotBeGivenUpAfterTheStartButAttendanceCanThenBeRecorded() {
        Course c = course("Run", 2);
        EnrollmentResponse e = seat("emp1", c);
        c.setStartDate(LocalDate.now().plusDays(3));
        courses.save(c);
        assertThrows(BusinessRuleException.class, () -> service.complete(e.getId(), true, "admin"));
        c.setStartDate(LocalDate.now().minusDays(1));
        courses.save(c);
        assertThrows(InvalidStatusException.class, () -> cancel("emp1", e.getId()));
        assertEquals(EnrollmentStatus.COMPLETED, service.complete(e.getId(), true, "admin").getStatus());
        assertEquals(EnrollmentStatus.ABSENT, service.complete(e.getId(), false, "admin").getStatus());
        assertEquals(1, courseService.getAllCourses("run", null).get(0).getApprovedCount(), "an absence still used the seat");
    }

    @Test
    void closingACourseCancelsEveryOpenRequestWithTheReason() {
        Course c = course("Closing", 1);
        EnrollmentResponse approved = seat("emp1", c);
        EnrollmentResponse waiting = ask("emp2", c);
        courseService.deleteCourse(c.getId());
        assertEquals(EnrollmentStatus.APPROVED, statusOf(approved.getId()));
        assertEquals(EnrollmentStatus.CANCELLED, statusOf(waiting.getId()));
        assertEquals("The course was closed", enrollments.findById(waiting.getId()).orElseThrow().getReason());
    }

    @Test
    void anAdminEnrollsDirectlyWithinCapacityAndSeesTheRoster() {
        Course c = course("Mandatory", 2);
        assertEquals(EnrollmentStatus.APPROVED, service.enroll(c.getId(), "emp1", "admin").getStatus());
        assertThrows(DuplicateEnrollmentException.class, () -> service.enroll(c.getId(), "emp1", "admin"));
        ask("emp2", c);
        assertEquals(EnrollmentStatus.APPROVED, service.enroll(c.getId(), "emp2", "admin").getStatus());
        assertThrows(CourseFullException.class, () -> service.enroll(c.getId(), "emp3", "admin"));
        assertThrows(FieldValidationException.class, () -> service.enroll(c.getId(), "admin", "admin"));
        assertEquals(2, service.roster(c.getId()).size());
    }

    @Test
    void listsArePagedAndSearchedInTheDatabase() {
        Course c = course("Alpha 100%", 5);
        course("Beta", 5);
        ask("emp1", c);
        ask("emp2", c);
        assertEquals(1, courseService.getActiveCourses(null, null, 0, 1).size());
        assertEquals(1, courseService.getActiveCourses("100%", null).size());
        assertEquals(0, courseService.getActiveCourses("_lpha", null).size());
        assertEquals(1, service.getAllEnrollments(null, c.getId(), "employee 2", 0, 10).size());
        assertEquals(1, service.getAllEnrollments(EnrollmentStatus.PENDING, null, null, 1, 1).size());
        assertThrows(FieldValidationException.class, () -> courseService.getActiveCourses(null, null, 0, 500));
    }

    private static CourseRequest request(String title, int capacity, LocalDate start, LocalDate deadline) {
        CourseRequest r = new CourseRequest();
        r.setTitle(title);
        r.setCategory("Cat");
        r.setCapacity(capacity);
        r.setStartDate(start);
        r.setEnrollmentDeadline(deadline);
        return r;
    }

    private static void together(List<Callable<Object>> work) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(work.size());
        CyclicBarrier start = new CyclicBarrier(work.size());
        List<Future<?>> results = new ArrayList<>();
        for (Callable<Object> w : work) {
            results.add(pool.submit(() -> {
                admin();
                start.await();
                try {
                    return w.call();
                } catch (InvalidStatusException | CourseFullException e) {
                    return null;
                } finally {
                    SecurityContextHolder.clearContext();
                }
            }));
        }
        for (Future<?> f : results) {
            f.get();
        }
        pool.shutdown();
    }

    @Test
    void freeingASeatWhileAnotherIsApprovedNeverOverfillsTheCourse() throws Exception {
        for (int round = 0; round < 10; round++) {
            Course c = course("Race " + round, 2);
            EnrollmentResponse seated = seat("emp1", c);
            EnrollmentResponse pending = ask("emp2", c);
            ask("emp3", c);
            together(List.of(() -> service.remove(seated.getId(), "admin", "Left"), () -> service.approve(pending.getId(), "admin")));
            admin();
            long taken = enrollments.countByCourseAndStatusIn(c, EnrollmentService.SEATED);
            long asking = enrollments.countByCourseAndStatus(c, EnrollmentStatus.PENDING);
            assertTrue(taken + asking <= 2, "round " + round + ": " + taken + " seated, " + asking + " pending");
            assertEquals(1, taken, "round " + round);
        }
    }
}
