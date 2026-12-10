package com.hackathon.visitors.repo;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.visitors.entity.VisitEvent;

public interface VisitEventRepository extends JpaRepository<VisitEvent, Long> {

    List<VisitEvent> findByVisitIdOrderByAtAscIdAsc(Long visitId);
}
