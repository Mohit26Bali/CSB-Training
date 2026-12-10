package com.hackathon.referral.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.referral.entity.Job;
import com.hackathon.referral.entity.Referral;
import com.hackathon.referral.entity.ReferralStatus;

import jakarta.persistence.LockModeType;

public interface ReferralRepository extends JpaRepository<Referral, Long> {

    Optional<Referral> findByJobAndCandidateEmail(Job job, String candidateEmail);

    long countByJob(Job job);

    long countByJobAndStatus(Job job, ReferralStatus status);

    @EntityGraph(attributePaths = { "job", "referrer" })
    List<Referral> findByCandidateEmailAndIdNotOrderBySubmittedAtDesc(String candidateEmail, Long id);

    /** Newest first. Every filter is optional; referrerId limits the list to one person's own referrals. */
    @EntityGraph(attributePaths = { "job", "referrer" })
    @Query("select r from Referral r where (:referrerId is null or r.referrer.id = :referrerId) "
            + "and (:jobId is null or r.job.id = :jobId) and (:status is null or r.status = :status) "
            + "and (:term is null or lower(r.candidateName) like :term escape '!' or lower(r.candidateEmail) like :term escape '!' "
            + "or lower(r.job.title) like :term escape '!' or lower(r.referrer.fullname) like :term escape '!' or r.id = :numberId) "
            + "order by r.submittedAt desc, r.id desc")
    List<Referral> search(@Param("referrerId") Long referrerId, @Param("jobId") Long jobId, @Param("status") ReferralStatus status,
            @Param("term") String term, @Param("numberId") Long numberId, Pageable pageable);

    /** [status, how many], for one person or (null) everyone. */
    @Query("select r.status, count(r) from Referral r where (:referrerId is null or r.referrer.id = :referrerId) group by r.status")
    List<Object[]> countByStatus(@Param("referrerId") Long referrerId);

    /** [job id, status, how many] for the given jobs. */
    @Query("select r.job.id, r.status, count(r) from Referral r where r.job.id in :jobIds group by r.job.id, r.status")
    List<Object[]> countByJobAndStatusIn(@Param("jobIds") Collection<Long> jobIds);

    /** The job of a referral, read without loading it, so the job can be locked first. */
    @Query("select r.job.id from Referral r where r.id = :id")
    Optional<Long> jobIdOf(@Param("id") Long id);

    /** Row lock so two people cannot move the same referral at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Referral r where r.id = :id")
    Optional<Referral> findByIdForUpdate(@Param("id") Long id);
}
