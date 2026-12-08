package com.hackathon.scholarship.repo;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.scholarship.entity.Application;
import com.hackathon.scholarship.entity.ApplicationStatus;
import com.hackathon.scholarship.entity.ScholarshipProgram;
import com.hackathon.scholarship.entity.User;

import jakarta.persistence.LockModeType;

public interface ApplicationRepository extends JpaRepository<Application, Long> {

    boolean existsByStudentAndProgram(User student, ScholarshipProgram program);

    @EntityGraph(attributePaths = { "student", "program" })
    List<Application> findByStudentOrderBySubmittedAtDesc(User student);

    @EntityGraph(attributePaths = { "student", "program" })
    List<Application> findAllByOrderBySubmittedAtDesc();

    Optional<Application> findByStudentAndProgram(User student, ScholarshipProgram program);

    long countByProgram(ScholarshipProgram program);

    long countByProgramAndStatus(ScholarshipProgram program, ApplicationStatus status);

    @EntityGraph(attributePaths = { "student", "program" })
    List<Application> findByIdIn(Collection<Long> ids);

    /** A student's own applications, with the programme, for the "my status" of each scholarship. */
    @EntityGraph(attributePaths = { "program" })
    @Query("select a from Application a where a.student.username = :username")
    List<Application> ofStudent(@Param("username") String username);

    /**
     * The admin's list. term is a lower-case LIKE pattern with '!' as the escape, or null. sort is "newest", "oldest" or "score"
     * (highest score first, then the earliest submitted).
     */
    @Query("select a.id from Application a join a.student s join a.program p where (:programId is null or p.id = :programId) "
            + "and (:status is null or a.status = :status) and (:term is null or lower(s.fullname) like :term escape '!' "
            + "or lower(s.username) like :term escape '!' or lower(a.course) like :term escape '!' or lower(p.name) like :term escape '!') "
            + "order by case when :sort = 'score' then a.eligibilityScore end desc, case when :sort = 'oldest' or :sort = 'score' then a.submittedAt end asc, "
            + "a.submittedAt desc, a.id desc")
    List<Long> adminIds(@Param("programId") Long programId, @Param("status") ApplicationStatus status, @Param("term") String term,
                        @Param("sort") String sort, Pageable page);

    @Query("select a.id from Application a where a.student = :student order by a.submittedAt desc, a.id desc")
    List<Long> mineIds(@Param("student") User student, Pageable page);

    /** (programme id, status, count, sum of scores, sum of what was awarded) for every programme and status. */
    @Query("select p.id, a.status, count(a), coalesce(sum(a.eligibilityScore), 0), coalesce(sum(coalesce(a.awardedAmount, p.amount)), 0) "
            + "from Application a join a.program p group by p.id, a.status")
    List<Object[]> statsRows();

    @Query("select min(a.submittedAt) from Application a where a.status = com.hackathon.scholarship.entity.ApplicationStatus.SUBMITTED")
    LocalDateTime oldestWaiting();

    @EntityGraph(attributePaths = { "program" })
    List<Application> findByStatusAndAwardedAmountIsNull(ApplicationStatus status);

    /** Row lock so two admins cannot decide the same application at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Application a where a.id = :id")
    Optional<Application> findByIdForUpdate(@Param("id") Long id);
}
