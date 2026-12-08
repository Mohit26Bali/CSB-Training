package com.hackathon.scholarship.repo;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.scholarship.entity.ScholarshipProgram;

public interface ScholarshipProgramRepository extends JpaRepository<ScholarshipProgram, Long> {

    List<ScholarshipProgram> findByActiveTrueOrderByDeadlineAsc();

    /** Row lock: applying, deciding and editing the criteria of one scholarship are handled one at a time. */
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select p from ScholarshipProgram p where p.id = :id")
    Optional<ScholarshipProgram> findByIdForUpdate(@org.springframework.data.repository.query.Param("id") Long id);

    List<ScholarshipProgram> findAllByOrderByDeadlineAsc();

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);
}
