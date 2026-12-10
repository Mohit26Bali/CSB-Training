package com.hackathon.enrollment.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.enrollment.dto.EnrollmentResponse;
import com.hackathon.enrollment.dto.HistoryEntry;
import com.hackathon.enrollment.dto.MessageResponse;
import com.hackathon.enrollment.entity.Course;
import com.hackathon.enrollment.entity.Enrollment;
import com.hackathon.enrollment.entity.EnrollmentEvent;
import com.hackathon.enrollment.entity.EnrollmentStatus;
import com.hackathon.enrollment.entity.Role;
import com.hackathon.enrollment.entity.User;
import com.hackathon.enrollment.exception.BusinessRuleException;
import com.hackathon.enrollment.exception.CourseFullException;
import com.hackathon.enrollment.exception.CourseInactiveException;
import com.hackathon.enrollment.exception.DuplicateEnrollmentException;
import com.hackathon.enrollment.exception.FieldValidationException;
import com.hackathon.enrollment.exception.InvalidStatusException;
import com.hackathon.enrollment.exception.ResourceNotFoundException;
import com.hackathon.enrollment.repo.CourseRepository;
import com.hackathon.enrollment.repo.EnrollmentEventRepository;
import com.hackathon.enrollment.repo.EnrollmentRepository;
import com.hackathon.enrollment.repo.UserRepository;

/**
 * Requests, the waiting list, decisions and attendance. Everything that can move a course's seats takes the course's row lock first and only
 * then the request's, under READ_COMMITTED, so counts read after waiting for the lock include what others have just committed.
 */
@Service
public class EnrollmentService {

    static final EnumSet<EnrollmentStatus> SEATED = EnumSet.of(EnrollmentStatus.APPROVED, EnrollmentStatus.COMPLETED, EnrollmentStatus.ABSENT);
    private static final EnumSet<EnrollmentStatus> WAITING = EnumSet.of(EnrollmentStatus.PENDING, EnrollmentStatus.WAITLISTED);
    private static final EnumSet<EnrollmentStatus> ON_ROSTER = EnumSet.of(EnrollmentStatus.APPROVED, EnrollmentStatus.COMPLETED,
            EnrollmentStatus.ABSENT, EnrollmentStatus.PENDING, EnrollmentStatus.WAITLISTED);

    private final EnrollmentRepository enrollmentRepository;
    private final EnrollmentEventRepository events;
    private final CourseRepository courseRepository;
    private final UserRepository userRepository;
    private final Clock clock;

    public EnrollmentService(EnrollmentRepository enrollmentRepository, EnrollmentEventRepository events, CourseRepository courseRepository,
                             UserRepository userRepository, Clock clock) {
        this.enrollmentRepository = enrollmentRepository;
        this.events = events;
        this.courseRepository = courseRepository;
        this.userRepository = userRepository;
        this.clock = clock;
    }

    // ---------- employee ----------

    /** Asks for a seat. A full course puts the request on its waiting list. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EnrollmentResponse requestEnrollment(String username, Long courseId) {
        User user = findUser(username);
        Course course = lockCourse(courseId);
        requireOpen(course);
        Enrollment enrollment = enrollmentRepository.findByUserAndCourse(user, course).orElse(null);
        if (enrollment != null && !enrollment.getStatus().mayAskAgain()) {
            throw new DuplicateEnrollmentException("You have already requested this course");
        }
        boolean queue = taken(course) >= course.getCapacity()
                || enrollmentRepository.countByCourseAndStatus(course, EnrollmentStatus.WAITLISTED) > 0;
        if (enrollment == null) {
            enrollment = new Enrollment(user, course);
        }
        enrollment.ask(queue ? EnrollmentStatus.WAITLISTED : EnrollmentStatus.PENDING, now());
        enrollment = enrollmentRepository.saveAndFlush(enrollment);
        log(enrollment, username, queue ? "Joined the waiting list" : "Requested");
        return view(enrollment);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<EnrollmentResponse> getMyEnrollments(String username) {
        return views(enrollmentRepository.mineIds(username, Pageable.unpaged()));
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<EnrollmentResponse> getMyEnrollments(String username, Integer page, Integer size) {
        return views(enrollmentRepository.mineIds(username, Paging.of(page, size)));
    }

    /** Withdraws a pending, waiting or (before the course starts) approved request. Someone else's looks like "not found". */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public MessageResponse cancel(String username, Long enrollmentId) {
        Course course = lockCourseOf(enrollmentId);
        Enrollment enrollment = lockEnrollment(enrollmentId);
        if (!enrollment.getUser().getUsername().equals(username)) {
            throw new ResourceNotFoundException("Enrollment not found with id " + enrollmentId);
        }
        if (!cancellable(enrollment, course)) {
            throw new InvalidStatusException(enrollment.getStatus() == EnrollmentStatus.APPROVED
                    ? "The course has started, so the seat can no longer be given up"
                    : "This request is " + enrollment.getStatus() + " and cannot be cancelled");
        }
        end(enrollment, EnrollmentStatus.CANCELLED, username, null, "Withdrawn");
        fillFreeSeats(course);
        return new MessageResponse("Enrollment request cancelled");
    }

    /** The history of one request, for its owner or an admin. */
    @Transactional(readOnly = true)
    public List<HistoryEntry> history(Long enrollmentId, String username, boolean admin) {
        Enrollment enrollment = enrollmentRepository.findById(enrollmentId)
                .filter(e -> admin || e.getUser().getUsername().equals(username))
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found with id " + enrollmentId));
        return events.findByEnrollmentOrderByHappenedAtAscIdAsc(enrollment).stream()
                .map(e -> new HistoryEntry(e.getStatus().name(), e.getActor(), e.getNote(), e.getHappenedAt())).toList();
    }

    // ---------- admin ----------

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public List<EnrollmentResponse> getAllEnrollments(EnrollmentStatus status) {
        return views(enrollmentRepository.searchIds(status, null, null, Pageable.unpaged()));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public List<EnrollmentResponse> getAllEnrollments(EnrollmentStatus status, Long courseId, String search, Integer page, Integer size) {
        return views(enrollmentRepository.searchIds(status, courseId, Paging.like(search), Paging.of(page, size)));
    }

    /** Everyone on a course who holds a seat or is waiting for one, in the order they asked. */
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public List<EnrollmentResponse> roster(Long courseId) {
        if (!courseRepository.existsById(courseId)) {
            throw new ResourceNotFoundException("Course not found with id " + courseId);
        }
        return views(enrollmentRepository.rosterIds(courseId, ON_ROSTER));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EnrollmentResponse approve(Long enrollmentId, String adminUsername) {
        Course course = lockCourseOf(enrollmentId);
        Enrollment enrollment = lockEnrollment(enrollmentId);
        if (enrollment.getStatus() != EnrollmentStatus.PENDING) {
            throw new InvalidStatusException("Enrollment is " + enrollment.getStatus() + " and cannot be approved");
        }
        requireRunning(course);
        requireFreeSeat(course);
        enrollment.decide(EnrollmentStatus.APPROVED, adminUsername, null, now());
        log(enrollment, adminUsername, "Approved");
        return view(enrollment);
    }

    /** A reason is required, and the employee may ask again. */
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EnrollmentResponse reject(Long enrollmentId, String adminUsername, String reason) {
        Course course = lockCourseOf(enrollmentId);
        Enrollment enrollment = lockEnrollment(enrollmentId);
        if (!WAITING.contains(enrollment.getStatus())) {
            throw new InvalidStatusException("Enrollment is already " + enrollment.getStatus() + " and cannot be changed");
        }
        String why = requireReason(reason);
        end(enrollment, EnrollmentStatus.REJECTED, adminUsername, why, why);
        fillFreeSeats(course);
        return view(enrollment);
    }

    /** Rejects every pending and waiting request of a course. */
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public MessageResponse rejectAllPending(Long courseId, String adminUsername, String reason) {
        Course course = lockCourse(courseId);
        String why = requireReason(reason);
        List<Enrollment> waiting = enrollmentRepository.findByCourseAndStatusInOrderByRequestedAtAscIdAsc(course, WAITING);
        waiting.forEach(e -> end(e, EnrollmentStatus.REJECTED, adminUsername, why, why));
        return new MessageResponse(waiting.size() + " pending request(s) rejected");
    }

    /** Takes someone off a course (pending, waiting or approved), with a reason they can read. */
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EnrollmentResponse remove(Long enrollmentId, String adminUsername, String reason) {
        Course course = lockCourseOf(enrollmentId);
        Enrollment enrollment = lockEnrollment(enrollmentId);
        if (!WAITING.contains(enrollment.getStatus()) && enrollment.getStatus() != EnrollmentStatus.APPROVED) {
            throw new InvalidStatusException("Enrollment is " + enrollment.getStatus() + " and cannot be removed");
        }
        String why = requireReason(reason);
        end(enrollment, EnrollmentStatus.CANCELLED, adminUsername, why, why);
        fillFreeSeats(course);
        return view(enrollment);
    }

    /** Gives someone a seat directly, for example for required training. Capacity still applies. */
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EnrollmentResponse enroll(Long courseId, String username, String adminUsername) {
        Course course = lockCourse(courseId);
        User user = userRepository.findByUsername(username.trim()).filter(u -> u.getRole() == Role.EMPLOYEE)
                .orElseThrow(() -> new FieldValidationException("username", "There is no employee called " + username.trim()));
        requireRunning(course);
        Enrollment enrollment = enrollmentRepository.findByUserAndCourse(user, course).orElse(null);
        if (enrollment != null && SEATED.contains(enrollment.getStatus())) {
            throw new DuplicateEnrollmentException(user.getFullname() + " already has a seat");
        }
        requireFreeSeat(course);
        if (enrollment == null) {
            enrollment = new Enrollment(user, course);
            enrollment.ask(EnrollmentStatus.PENDING, now());
        }
        enrollment.decide(EnrollmentStatus.APPROVED, adminUsername, null, now());
        enrollment = enrollmentRepository.saveAndFlush(enrollment);
        log(enrollment, adminUsername, "Enrolled by an admin");
        return view(enrollment);
    }

    /** After the course has started (or when it has no start date): did they complete it? */
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EnrollmentResponse complete(Long enrollmentId, boolean completed, String adminUsername) {
        Course course = lockCourseOf(enrollmentId);
        Enrollment enrollment = lockEnrollment(enrollmentId);
        if (!SEATED.contains(enrollment.getStatus())) {
            throw new InvalidStatusException("Only people with a seat can be marked completed or absent");
        }
        if (course.getStartDate() != null && course.getStartDate().isAfter(today())) {
            throw new BusinessRuleException("The course has not started yet");
        }
        enrollment.decide(completed ? EnrollmentStatus.COMPLETED : EnrollmentStatus.ABSENT, adminUsername, null, now());
        log(enrollment, adminUsername, completed ? "Completed" : "Did not attend");
        return view(enrollment);
    }

    // ---------- used by CourseService, which already holds the course lock ----------

    /** Cancels every pending and waiting request of a course that is being closed. */
    @Transactional
    public int closeRequests(Course course, String adminUsername) {
        List<Enrollment> waiting = enrollmentRepository.findByCourseAndStatusInOrderByRequestedAtAscIdAsc(course, WAITING);
        waiting.forEach(e -> end(e, EnrollmentStatus.CANCELLED, adminUsername, "The course was closed", "The course was closed"));
        return waiting.size();
    }

    /** Moves people from the waiting list to pending while there are seats nobody is already asking for. */
    @Transactional
    public void fillFreeSeats(Course course) {
        if (!course.isOpen(today()) && !(course.isActive() && !course.hasStarted(today()))) {
            return;
        }
        long free = course.getCapacity() - taken(course) - enrollmentRepository.countByCourseAndStatus(course, EnrollmentStatus.PENDING);
        if (free <= 0) {
            return;
        }
        enrollmentRepository.findByCourseAndStatusInOrderByRequestedAtAscIdAsc(course, EnumSet.of(EnrollmentStatus.WAITLISTED)).stream()
                .limit(free)
                .forEach(e -> {
                    e.promote();
                    log(e, "system", "A seat came free");
                });
    }

    // ---------- helpers ----------

    private void end(Enrollment enrollment, EnrollmentStatus status, String who, String reason, String note) {
        enrollment.decide(status, who, reason, now());
        log(enrollment, who, note);
    }

    private void log(Enrollment enrollment, String actor, String note) {
        events.save(new EnrollmentEvent(enrollment, actor, note, now()));
    }

    private void requireOpen(Course course) {
        if (!course.isActive()) {
            throw new CourseInactiveException("Course '" + course.getTitle() + "' is not active");
        }
        if (course.hasStarted(today())) {
            throw new BusinessRuleException("Course '" + course.getTitle() + "' has already started");
        }
        if (!course.isOpen(today())) {
            throw new BusinessRuleException("The deadline to ask for '" + course.getTitle() + "' has passed");
        }
    }

    /** Seats can only be given while the course is active and has not started. */
    private void requireRunning(Course course) {
        if (!course.isActive()) {
            throw new CourseInactiveException("Course '" + course.getTitle() + "' is not active");
        }
        if (course.hasStarted(today())) {
            throw new BusinessRuleException("Course '" + course.getTitle() + "' has already started");
        }
    }

    private void requireFreeSeat(Course course) {
        if (taken(course) >= course.getCapacity()) {
            throw new CourseFullException("Course '" + course.getTitle() + "' is full");
        }
    }

    private static String requireReason(String reason) {
        if (reason == null || reason.isBlank()) {
            throw new FieldValidationException("reason", "Give a reason");
        }
        return reason.trim();
    }

    private long taken(Course course) {
        return enrollmentRepository.countByCourseAndStatusIn(course, SEATED);
    }

    private boolean cancellable(Enrollment e, Course course) {
        return WAITING.contains(e.getStatus()) || (e.getStatus() == EnrollmentStatus.APPROVED && !course.hasStarted(today()));
    }

    private Course lockCourse(Long courseId) {
        return courseRepository.findByIdForUpdate(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course not found with id " + courseId));
    }

    private Course lockCourseOf(Long enrollmentId) {
        return lockCourse(enrollmentRepository.courseIdOf(enrollmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found with id " + enrollmentId)));
    }

    private Enrollment lockEnrollment(Long id) {
        return enrollmentRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found with id " + id));
    }

    private User findUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    /** The rows for these ids, in the same order. */
    private List<EnrollmentResponse> views(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Enrollment> byId = enrollmentRepository.findByIdIn(ids).stream().collect(Collectors.toMap(Enrollment::getId, Function.identity()));
        return ids.stream().map(i -> view(byId.get(i))).toList();
    }

    private EnrollmentResponse view(Enrollment e) {
        Course c = e.getCourse();
        Long position = e.getStatus() == EnrollmentStatus.WAITLISTED
                ? enrollmentRepository.waitlistPosition(c.getId(), e.getRequestedAt(), e.getId()) : null;
        return new EnrollmentResponse(e.getId(), c.getId(), c.getTitle(), e.getUser().getUsername(), e.getUser().getFullname(),
                e.getStatus(), e.getRequestedAt(), e.getDecidedBy(), e.getDecidedAt(), e.getReason(), position, c.getStartDate(),
                cancellable(e, c));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    private LocalDate today() {
        return LocalDate.now(clock);
    }
}
