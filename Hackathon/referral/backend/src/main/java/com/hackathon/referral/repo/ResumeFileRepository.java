package com.hackathon.referral.repo;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.referral.entity.ResumeFile;

public interface ResumeFileRepository extends JpaRepository<ResumeFile, Long> {
}
