package com.hackathon.enrollment.service;

import java.time.LocalDate;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.enrollment.dto.CourseRequest;
import com.hackathon.enrollment.dto.CourseResponse;
import com.hackathon.enrollment.dto.CourseStatusCount;
import com.hackathon.enrollment.dto.MessageResponse;
import com.hackathon.enrollment.entity.Course;
import com.hackathon.enrollment.entity.EnrollmentStatus;
import com.hackathon.enrollment.exception.DuplicateCourseException;
import com.hackathon.enrollment.exception.InvalidCapacityException;
import com.hackathon.enrollment.exception.ResourceNotFoundException;
import com.hackathon.enrollment.repo.CourseRepository;
import com.hackathon.enrollment.repo.EnrollmentRepository;

@Service
public class CourseService {

    private final CourseRepository courseRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final EnrollmentService enrollments;
    private final java.time.Clock clock;

    public CourseService(CourseRepository courseRepository,
                         EnrollmentRepository enrollmentRepository,
                         EnrollmentService enrollments, java.time.Clock clock) {
        this.enrollments = enrollments;
        this.clock = clock;
        this.courseRepository = courseRepository;
        this.enrollmentRepository = enrollmentRepository;
    }

    @Transactional(readOnly = true)
    public List<CourseResponse> getActiveCourses(String search, String category) {
        return list(true, search, category, null, null);
    }

    @Transactional(readOnly = true)
    public List<CourseResponse> getActiveCourses(String search, String category, Integer page, Integer size) {
        return list(true, search, category, page, size);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public List<CourseResponse> getAllCourses(String search, String category) {
        return list(false, search, category, null, null);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public List<CourseResponse> getAllCourses(String search, String category, Integer page, Integer size) {
        return list(false, search, category, page, size);
    }

    private List<CourseResponse> list(boolean activeOnly, String search, String category, Integer page, Integer size) {
        String cat = category == null || category.isBlank() ? null : category.trim().toLowerCase();
        List<Long> ids = courseRepository.searchIds(activeOnly, Paging.like(search), cat, Paging.of(page, size));
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Course> byId = courseRepository.findByIdIn(ids).stream().collect(Collectors.toMap(Course::getId, c -> c));
        return toResponses(ids.stream().map(byId::get).collect(Collectors.toList()));
    }

    /** Distinct categories of active courses, alphabetically. */
    @Transactional(readOnly = true)
    public List<String> getCategories() {
        return courseRepository.findByActiveTrue().stream()
                .map(Course::getCategory)
                .filter(c -> c != null && !c.isBlank())
                .distinct()
                .sorted(String.CASE_INSENSITIVE_ORDER)
                .collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public CourseResponse createCourse(CourseRequest request) {
        String title = request.getTitle().trim();
        if (courseRepository.existsByTitleIgnoreCase(title)) {
            throw new DuplicateCourseException("A course titled '" + title + "' already exists");
        }
        Course course = new Course(title, clean(request.getDescription()),
                request.getCategory().trim(), request.getCapacity());
        course.setImageUrl(clean(request.getImageUrl()));
        setDates(course, request);
        if (request.getActive() != null) {
            course.setActive(request.getActive());
        }
        return toResponse(courseRepository.save(course));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CourseResponse updateCourse(Long id, CourseRequest request) {
        // Row lock: an approval cannot slip in between the capacity check and the save.
        Course course = courseRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Course not found with id " + id));

        String title = request.getTitle().trim();
        if (!title.equalsIgnoreCase(course.getTitle())
                && courseRepository.existsByTitleIgnoreCaseAndIdNot(title, id)) {
            throw new DuplicateCourseException("A course titled '" + title + "' already exists");
        }

        long approved = enrollmentRepository.countByCourseAndStatusIn(course, EnrollmentService.SEATED);
        if (request.getCapacity() < approved) {
            throw new InvalidCapacityException("Capacity cannot be lower than the " + approved
                    + " seat(s) already approved");
        }

        course.setTitle(title);
        course.setDescription(clean(request.getDescription()));
        course.setCategory(request.getCategory().trim());
        course.setCapacity(request.getCapacity());
        course.setImageUrl(clean(request.getImageUrl()));
        setDates(course, request);
        boolean wasActive = course.isActive();
        if (request.getActive() != null) {
            course.setActive(request.getActive());
        }
        Course saved = courseRepository.save(course);
        if (wasActive && !saved.isActive()) {
            enrollments.closeRequests(saved, signedIn());
        } else {
            enrollments.fillFreeSeats(saved);
        }
        return toResponse(saved);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public MessageResponse deleteCourse(Long id) {
        Course course = courseRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Course not found with id " + id));
        if (enrollmentRepository.existsByCourse(course)) {
            course.setActive(false);
            courseRepository.save(course);
            enrollments.closeRequests(course, signedIn());
            return new MessageResponse("Course has enrollments, so it was deactivated instead of deleted");
        }
        courseRepository.delete(course);
        return new MessageResponse("Course deleted");
    }

    private static String signedIn() {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? "system" : auth.getName();
    }

    private static void setDates(Course course, CourseRequest request) {
        if (request.getStartDate() != null && request.getEnrollmentDeadline() != null
                && request.getEnrollmentDeadline().isAfter(request.getStartDate())) {
            throw new com.hackathon.enrollment.exception.FieldValidationException("enrollmentDeadline",
                    "The deadline cannot be after the start date");
        }
        course.setStartDate(request.getStartDate());
        course.setEnrollmentDeadline(request.getEnrollmentDeadline());
    }

    private String clean(String text) {
        return (text == null || text.isBlank()) ? null : text.trim();
    }

    /** Builds responses for many courses using a single grouped count query. */
    private List<CourseResponse> toResponses(List<Course> courses) {
        if (courses.isEmpty()) {
            return List.of();
        }
        Map<Long, Map<EnrollmentStatus, Long>> counts = enrollmentRepository
                .countGroupedByCourseAndStatus(courses.stream().map(Course::getId).toList()).stream()
                .collect(Collectors.groupingBy(CourseStatusCount::courseId,
                        Collectors.toMap(CourseStatusCount::status, CourseStatusCount::total)));
        return courses.stream()
                .map(c -> toResponse(c, counts.getOrDefault(c.getId(), Map.of())))
                .collect(Collectors.toList());
    }

    private CourseResponse toResponse(Course course) {
        return toResponses(List.of(course)).get(0);
    }

    private CourseResponse toResponse(Course course, Map<EnrollmentStatus, Long> counts) {
        long seated = EnrollmentService.SEATED.stream().mapToLong(s -> counts.getOrDefault(s, 0L)).sum();
        return new CourseResponse(course.getId(), course.getTitle(), course.getDescription(),
                course.getCategory(), course.getImageUrl(), course.getCapacity(), course.isActive(), seated,
                counts.getOrDefault(EnrollmentStatus.PENDING, 0L), counts.getOrDefault(EnrollmentStatus.WAITLISTED, 0L),
                course.getStartDate(), course.getEnrollmentDeadline(), course.isOpen(LocalDate.now(clock)));
    }
}
