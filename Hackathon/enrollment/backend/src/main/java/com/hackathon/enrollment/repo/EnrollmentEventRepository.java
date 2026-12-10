package com.hackathon.enrollment.repo;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.enrollment.entity.Enrollment;
import com.hackathon.enrollment.entity.EnrollmentEvent;

public interface EnrollmentEventRepository extends JpaRepository<EnrollmentEvent, Long> {

    List<EnrollmentEvent> findByEnrollmentOrderByHappenedAtAscIdAsc(Enrollment enrollment);
}
