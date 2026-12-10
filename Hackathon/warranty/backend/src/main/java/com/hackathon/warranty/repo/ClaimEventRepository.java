package com.hackathon.warranty.repo;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.warranty.entity.ClaimEvent;

public interface ClaimEventRepository extends JpaRepository<ClaimEvent, Long> {

    List<ClaimEvent> findByClaimIdOrderByAtAscIdAsc(Long claimId);
}
