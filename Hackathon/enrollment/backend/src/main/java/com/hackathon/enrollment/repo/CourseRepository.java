package com.hackathon.enrollment.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.enrollment.entity.Course;

import jakarta.persistence.LockModeType;

public interface CourseRepository extends JpaRepository<Course, Long> {

    List<Course> findByActiveTrue();

    boolean existsByTitleIgnoreCase(String title);

    boolean existsByTitleIgnoreCaseAndIdNot(String title, Long id);

    /** Courses by title, ids first, so paging happens in SQL. q is lower-case and LIKE-escaped with "!". */
    @Query("select c.id from Course c where (:activeOnly = false or c.active = true)"
            + " and (:category is null or lower(c.category) = :category)"
            + " and (:q is null or lower(c.title) like :q escape '!' or lower(coalesce(c.description, '')) like :q escape '!')"
            + " order by lower(c.title), c.id")
    List<Long> searchIds(@Param("activeOnly") boolean activeOnly, @Param("q") String q, @Param("category") String category, Pageable pageable);

    List<Course> findByIdIn(Collection<Long> ids);

    /** Takes a row lock (SELECT ... FOR UPDATE) so everything that moves a course's seats runs one at a time. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Course c where c.id = :id")
    Optional<Course> findByIdForUpdate(@Param("id") Long id);
}
