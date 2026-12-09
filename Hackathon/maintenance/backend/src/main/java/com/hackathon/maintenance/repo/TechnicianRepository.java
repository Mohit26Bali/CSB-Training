package com.hackathon.maintenance.repo;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.maintenance.entity.Technician;

import jakarta.persistence.LockModeType;

public interface TechnicianRepository extends JpaRepository<Technician, Long> {

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);

    List<Technician> findAllByOrderByNameAsc();

    /**
     * Row lock. Assigning a request and making a technician unavailable both take it first, so they cannot interleave:
     * a technician can never end up unavailable while holding a job.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Technician t where t.id = :id")
    Optional<Technician> findByIdForUpdate(@Param("id") Long id);
}
