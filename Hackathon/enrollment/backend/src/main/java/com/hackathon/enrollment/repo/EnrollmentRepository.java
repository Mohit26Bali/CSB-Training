package com.hackathon.enrollment.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.enrollment.dto.CourseStatusCount;
import com.hackathon.enrollment.entity.Course;
import com.hackathon.enrollment.entity.Enrollment;
import com.hackathon.enrollment.entity.EnrollmentStatus;
import com.hackathon.enrollment.entity.User;

import jakarta.persistence.LockModeType;

public interface EnrollmentRepository extends JpaRepository<Enrollment, Long> {

    boolean existsByUserAndCourse(User user, Course course);

    Optional<Enrollment> findByUserAndCourse(User user, Course course);

    @EntityGraph(attributePaths = { "user", "course" })
    List<Enrollment> findByIdIn(Collection<Long> ids);

    /** The admin list, ids first, newest request first. */
    @Query("select e.id from Enrollment e where (:status is null or e.status = :status) and (:courseId is null or e.course.id = :courseId)"
            + " and (:q is null or lower(e.user.fullname) like :q escape '!' or lower(e.user.username) like :q escape '!'"
            + "      or lower(e.course.title) like :q escape '!')"
            + " order by e.requestedAt desc, e.id desc")
    List<Long> searchIds(@Param("status") EnrollmentStatus status, @Param("courseId") Long courseId, @Param("q") String q, Pageable pageable);

    @Query("select e.id from Enrollment e where e.user.username = :username order by e.requestedAt desc, e.id desc")
    List<Long> mineIds(@Param("username") String username, Pageable pageable);

    /** Everyone on a course who is or was in the running, in the order they asked. */
    @Query("select e.id from Enrollment e where e.course.id = :courseId and e.status in :statuses order by e.requestedAt, e.id")
    List<Long> rosterIds(@Param("courseId") Long courseId, @Param("statuses") Collection<EnrollmentStatus> statuses);

    List<Enrollment> findByCourseAndStatusInOrderByRequestedAtAscIdAsc(Course course, Collection<EnrollmentStatus> statuses);

    long countByCourseAndStatus(Course course, EnrollmentStatus status);

    long countByCourseAndStatusIn(Course course, Collection<EnrollmentStatus> statuses);

    boolean existsByCourse(Course course);

    /** One query for the counts of these courses, instead of one count query per course. */
    @Query("select new com.hackathon.enrollment.dto.CourseStatusCount(e.course.id, e.status, count(e)) "
            + "from Enrollment e where e.course.id in :ids group by e.course.id, e.status")
    List<CourseStatusCount> countGroupedByCourseAndStatus(@Param("ids") Collection<Long> ids);

    @Query("select e.status, count(e) from Enrollment e group by e.status")
    List<Object[]> countsByStatus();

    /** A waiting-list place: 1 for the one who asked first. */
    @Query("select count(e) from Enrollment e where e.course.id = :courseId and e.status = com.hackathon.enrollment.entity.EnrollmentStatus.WAITLISTED"
            + " and (e.requestedAt < :at or (e.requestedAt = :at and e.id <= :id))")
    long waitlistPosition(@Param("courseId") Long courseId, @Param("at") java.time.LocalDateTime at, @Param("id") Long id);

    /** The course of a request, read without loading the request, so the course can be locked first. */
    @Query("select e.course.id from Enrollment e where e.id = :id")
    Optional<Long> courseIdOf(@Param("id") Long id);

    /** Row lock so two people cannot decide the same request at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Enrollment e where e.id = :id")
    Optional<Enrollment> findByIdForUpdate(@Param("id") Long id);
}
