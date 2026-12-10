package com.hackathon.referral.repo;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.referral.entity.ReferralEvent;

public interface ReferralEventRepository extends JpaRepository<ReferralEvent, Long> {

    List<ReferralEvent> findByReferralIdOrderByAtAscIdAsc(Long referralId);
}
