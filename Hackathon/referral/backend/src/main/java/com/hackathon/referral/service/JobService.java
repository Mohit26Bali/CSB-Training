package com.hackathon.referral.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.referral.dto.JobRequest;
import com.hackathon.referral.dto.JobResponse;
import com.hackathon.referral.entity.Job;
import com.hackathon.referral.entity.JobStatus;
import com.hackathon.referral.entity.ReferralStatus;
import com.hackathon.referral.exception.FieldValidationException;
import com.hackathon.referral.exception.InvalidStatusException;
import com.hackathon.referral.exception.ResourceNotFoundException;
import com.hackathon.referral.repo.JobRepository;
import com.hackathon.referral.repo.ReferralRepository;

@Service
public class JobService {

    private final JobRepository jobs;
    private final ReferralRepository referrals;

    private final Clock clock;

    public JobService(JobRepository jobs, ReferralRepository referrals, Clock clock) {
        this.clock = clock;
        this.jobs = jobs;
        this.referrals = referrals;
    }

    // ---------- everyone signed in ----------

    /** Published jobs only. search matches title, department, location, description and skills; skill matches one skill whole. */
    @Transactional(readOnly = true)
    public List<JobResponse> listOpen(String search, String skill, Integer page, Integer size) {
        String wanted = (skill == null || skill.isBlank()) ? null
                : "%," + Paging.like(skill).substring(1, Paging.like(skill).length() - 1) + ",%";
        return withCounts(jobs.searchOpen(Paging.like(search), wanted, Paging.of(page, size)), false);
    }

    public List<JobResponse> listOpen(String search, String skill) {
        return listOpen(search, skill, null, null);
    }

    /** Every skill used by a published job, alphabetically, for the skill filter. */
    @Transactional(readOnly = true)
    public List<String> openSkills() {
        return jobs.findByStatusOrderByPublishedAtDesc(JobStatus.PUBLISHED).stream()
                .flatMap(j -> j.getSkillList().stream())
                .collect(Collectors.toMap(s -> s.toLowerCase(Locale.ROOT), s -> s, (a, b) -> a))
                .values().stream().sorted(String.CASE_INSENSITIVE_ORDER).collect(Collectors.toList());
    }

    // ---------- recruiter ----------

    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional(readOnly = true)
    public List<JobResponse> listAll(JobStatus status, String search, Integer page, Integer size) {
        return withCounts(jobs.searchAll(status, Paging.like(search), Paging.of(page, size)), true);
    }

    @PreAuthorize("hasRole('RECRUITER')")
    public List<JobResponse> listAll(JobStatus status) {
        return listAll(status, null, null, null);
    }

    /** Employees learn how many were hired, never how many were referred. */
    private List<JobResponse> withCounts(List<Job> list, boolean recruiter) {
        Map<Long, long[]> counts = new java.util.HashMap<>();
        if (!list.isEmpty()) {
            for (Object[] row : referrals.countByJobAndStatusIn(list.stream().map(Job::getId).toList())) {
                long[] c = counts.computeIfAbsent((Long) row[0], k -> new long[2]);
                long n = ((Number) row[2]).longValue();
                c[0] += n;
                if (row[1] == ReferralStatus.SELECTED) {
                    c[1] += n;
                }
            }
        }
        return list.stream().map(j -> {
            long[] c = counts.getOrDefault(j.getId(), new long[2]);
            return JobResponse.from(j, recruiter ? c[0] : 0, c[1]);
        }).collect(Collectors.toList());
    }

    private JobResponse response(Job job) {
        return JobResponse.from(job, countFor(job), referrals.countByJobAndStatus(job, ReferralStatus.SELECTED));
    }

    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional
    public JobResponse create(JobRequest request, String recruiter) {
        Job job = new Job(request.title().trim(), request.department().trim(), request.location().trim(),
                request.description().trim(), cleanSkills(request), recruiter);
        job.setOpenings(request.openings() == null ? 1 : request.openings());
        job.setCreatedAt(LocalDateTime.now(clock));
        return JobResponse.from(jobs.save(job), 0);
    }

    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public JobResponse update(Long id, JobRequest request) {
        Job job = lock(id);
        if (request.openings() != null) {
            long hired = referrals.countByJobAndStatus(job, ReferralStatus.SELECTED);
            if (request.openings() < hired) {
                throw new FieldValidationException("openings", hired + " already selected, so there cannot be fewer openings than that");
            }
            job.setOpenings(request.openings());
        }
        job.update(request.title().trim(), request.department().trim(), request.location().trim(),
                request.description().trim(), cleanSkills(request));
        return response(job);
    }

    /** DRAFT or CLOSED -> PUBLISHED. */
    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public JobResponse publish(Long id) {
        Job job = lock(id);
        if (job.getStatus() == JobStatus.PUBLISHED) {
            throw new InvalidStatusException("This job is already published");
        }
        if (referrals.countByJobAndStatus(job, ReferralStatus.SELECTED) >= job.getOpenings()) {
            throw new InvalidStatusException("All openings are filled; add an opening first");
        }
        job.publish(LocalDateTime.now(clock));
        return response(job);
    }

    /** PUBLISHED -> CLOSED: it stops accepting referrals; existing referrals carry on. */
    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public JobResponse close(Long id) {
        Job job = lock(id);
        if (job.getStatus() != JobStatus.PUBLISHED) {
            throw new InvalidStatusException("Only a published job can be closed; this one is "
                    + job.getStatus().name().toLowerCase(Locale.ROOT));
        }
        job.close();
        return response(job);
    }

    // ---------- helpers ----------

    private List<String> cleanSkills(JobRequest request) {
        List<String> skills = request.skills().stream().map(String::trim).filter(s -> !s.isEmpty())
                .collect(Collectors.toMap(s -> s.toLowerCase(Locale.ROOT), s -> s, (a, b) -> a, java.util.LinkedHashMap::new))
                .values().stream().toList();
        if (skills.isEmpty()) {
            throw new FieldValidationException("skills", "Add at least one skill");
        }
        if (skills.stream().anyMatch(s -> s.contains(","))) {
            throw new FieldValidationException("skills", "A skill cannot contain a comma");
        }
        if (String.join(",", skills).length() > 300) {
            throw new FieldValidationException("skills", "These skills are too long together (300 characters at most)");
        }
        return skills;
    }

    private long countFor(Job job) {
        return referrals.countByJob(job);
    }

    private Job lock(Long id) {
        return jobs.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Job not found with id " + id));
    }
}
