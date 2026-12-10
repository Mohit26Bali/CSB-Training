package com.hackathon.referral.repo;

import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.referral.entity.Job;
import com.hackathon.referral.entity.JobStatus;

import jakarta.persistence.LockModeType;

public interface JobRepository extends JpaRepository<Job, Long> {

    List<Job> findByStatusOrderByPublishedAtDesc(JobStatus status);

    long countByStatus(JobStatus status);

    /** Published jobs, newest first. The skill is matched whole (the column is comma separated). */
    @Query("select j from Job j where j.status = com.hackathon.referral.entity.JobStatus.PUBLISHED "
            + "and (:term is null or lower(j.title) like :term escape '!' or lower(j.department) like :term escape '!' "
            + "or lower(j.location) like :term escape '!' or lower(j.description) like :term escape '!' or lower(j.skills) like :term escape '!') "
            + "and (:skill is null or concat(',', lower(j.skills), ',') like :skill escape '!') order by j.publishedAt desc, j.id desc")
    List<Job> searchOpen(@Param("term") String term, @Param("skill") String skill, Pageable pageable);

    @Query("select j from Job j where (:status is null or j.status = :status) "
            + "and (:term is null or lower(j.title) like :term escape '!' or lower(j.department) like :term escape '!') "
            + "order by j.createdAt desc, j.id desc")
    List<Job> searchAll(@Param("status") JobStatus status, @Param("term") String term, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select j from Job j where j.id = :id")
    Optional<Job> findByIdForUpdate(@Param("id") Long id);
}
