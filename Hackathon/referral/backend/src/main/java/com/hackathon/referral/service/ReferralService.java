package com.hackathon.referral.service;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.referral.dto.EventResponse;
import com.hackathon.referral.dto.FileContent;
import com.hackathon.referral.dto.JobStats;
import com.hackathon.referral.dto.OtherReferral;
import com.hackathon.referral.dto.ReferralDetail;
import com.hackathon.referral.dto.RecruiterDashboard;
import com.hackathon.referral.dto.ReferralRequest;
import com.hackathon.referral.dto.ReferralResponse;
import com.hackathon.referral.dto.StatusCount;
import com.hackathon.referral.entity.Job;
import com.hackathon.referral.entity.JobStatus;
import com.hackathon.referral.entity.Referral;
import com.hackathon.referral.entity.ReferralEvent;
import com.hackathon.referral.entity.ResumeFile;
import com.hackathon.referral.entity.ReferralStatus;
import com.hackathon.referral.entity.User;
import com.hackathon.referral.exception.BusinessRuleException;
import com.hackathon.referral.exception.ConflictException;
import com.hackathon.referral.exception.FieldValidationException;
import com.hackathon.referral.exception.InvalidStatusException;
import com.hackathon.referral.exception.ResourceNotFoundException;
import com.hackathon.referral.repo.JobRepository;
import com.hackathon.referral.repo.ReferralEventRepository;
import com.hackathon.referral.repo.ReferralRepository;
import com.hackathon.referral.repo.ResumeFileRepository;
import com.hackathon.referral.repo.UserRepository;

@Service
public class ReferralService {

    public static final int MAX_RESUME_BYTES = 5 * 1024 * 1024;

    private final ReferralRepository referrals;
    private final JobRepository jobs;
    private final UserRepository users;
    private final ReferralEventRepository events;
    private final ResumeFileRepository files;
    private final Clock clock;

    public ReferralService(ReferralRepository referrals, JobRepository jobs, UserRepository users, ReferralEventRepository events,
                           ResumeFileRepository files, Clock clock) {
        this.referrals = referrals;
        this.jobs = jobs;
        this.users = users;
        this.events = events;
        this.files = files;
        this.clock = clock;
    }

    // ---------- employee ----------

    /**
     * Takes the job's row lock first, so a job cannot be closed or filled in the middle of a referral, and two people referring the same
     * candidate are handled one after the other.
     */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ReferralResponse refer(String username, ReferralRequest request) {
        User referrer = findUser(username);
        Job job = jobs.findByIdForUpdate(request.jobId())
                .orElseThrow(() -> new FieldValidationException("jobId", "That job does not exist"));
        if (job.getStatus() != JobStatus.PUBLISHED) {
            throw new BusinessRuleException("'" + job.getTitle() + "' is not open for referrals");
        }
        String email = request.candidateEmail().trim().toLowerCase(Locale.ROOT);
        LocalDateTime now = now();
        String name = request.candidateName().trim();
        String phone = blankToNull(request.candidatePhone());
        String url = blankToNull(request.resumeUrl());
        String notes = blankToNull(request.notes());

        Referral referral = referrals.findByJobAndCandidateEmail(job, email).orElse(null);
        if (referral != null) {
            if (referral.getStatus() != ReferralStatus.WITHDRAWN) {
                throw duplicate(job);
            }
            if (files.existsById(referral.getId())) {
                files.deleteById(referral.getId());
            }
            referral.restart(referrer, name, phone, url, notes, now);
        } else {
            referral = new Referral(job, referrer, name, email, phone, url, notes);
            referral.setSubmittedAt(now);
        }
        referral.setConsentAt(now);
        try {
            referrals.saveAndFlush(referral);
        } catch (DataIntegrityViolationException ex) { // the same candidate referred at the same moment
            throw duplicate(job);
        }
        events.save(new ReferralEvent(referral, ReferralStatus.SUBMITTED, referrer.getFullname(), null, null, now));
        return ReferralResponse.from(referral);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<ReferralResponse> myReferrals(String username, ReferralStatus status, String search, Integer page, Integer size) {
        return find(findUser(username).getId(), null, status, search, page, size);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    public List<ReferralResponse> myReferrals(String username, ReferralStatus status) {
        return myReferrals(username, status, null, null, null);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<StatusCount> mySummary(String username) {
        return counts(findUser(username).getId());
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public ReferralDetail myReferral(Long id, String username) {
        Referral referral = referrals.findById(id).filter(r -> r.getReferrer().getUsername().equals(username)).orElseThrow(() -> notFound(id));
        return detail(referral, false);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ReferralResponse withdraw(Long id, String reason, String username) {
        Referral referral = lockOwn(id, username);
        requireOpen(referral);
        User referrer = findUser(username);
        LocalDateTime now = now();
        String why = blankToNull(reason);
        referral.moveTo(ReferralStatus.WITHDRAWN, username, why, now);
        events.save(new ReferralEvent(referral, ReferralStatus.WITHDRAWN, referrer.getFullname(), why, null, now));
        return ReferralResponse.from(referral);
    }

    /** One PDF per referral; uploading again replaces it. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ReferralResponse uploadResume(Long id, String username, String fileName, byte[] data) {
        Referral referral = lockOwn(id, username);
        requireOpen(referral);
        if (data == null || data.length == 0) {
            throw new FieldValidationException("file", "Choose a file");
        }
        if (data.length > MAX_RESUME_BYTES) {
            throw new FieldValidationException("file", "The file must be 5 MB or smaller");
        }
        if (data.length < 5 || !new String(data, 0, 5, StandardCharsets.US_ASCII).equals("%PDF-")) {
            throw new FieldValidationException("file", "The resume must be a PDF");
        }
        LocalDateTime now = now();
        ResumeFile file = files.findById(id).orElse(null);
        if (file == null) {
            files.save(new ResumeFile(referral, data, now));
        } else {
            file.replace(data, now);
        }
        referral.setResumeFileName(safeName(fileName));
        return ReferralResponse.from(referral);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public FileContent myResume(Long id, String username) {
        return resume(referrals.findById(id).filter(r -> r.getReferrer().getUsername().equals(username)).orElseThrow(() -> notFound(id)));
    }

    // ---------- recruiter ----------

    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional(readOnly = true)
    public List<ReferralResponse> list(Long jobId, ReferralStatus status, String search, Integer page, Integer size) {
        return find(null, jobId, status, search, page, size);
    }

    @PreAuthorize("hasRole('RECRUITER')")
    public List<ReferralResponse> list(Long jobId, ReferralStatus status, String search) {
        return list(jobId, status, search, null, null);
    }

    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional(readOnly = true)
    public ReferralDetail anyReferral(Long id) {
        return detail(referrals.findById(id).orElseThrow(() -> notFound(id)), true);
    }

    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional(readOnly = true)
    public FileContent anyResume(Long id) {
        return resume(referrals.findById(id).orElseThrow(() -> notFound(id)));
    }

    /**
     * Moves a referral to the next stage (or to REJECTED). The job is locked before the referral, so that selecting the last opening can
     * close it and two selections cannot both take that opening.
     */
    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ReferralResponse updateStatus(Long id, String recruiter, String target, String note, String privateNote) {
        ReferralStatus next = parse(target);
        Long jobId = referrals.jobIdOf(id).orElseThrow(() -> notFound(id));
        Job job = jobs.findByIdForUpdate(jobId).orElseThrow(() -> notFound(id));
        Referral referral = referrals.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        ReferralStatus current = referral.getStatus();
        if (current.isFinal()) {
            throw new InvalidStatusException("This referral is already " + word(current) + " and cannot be changed");
        }
        if (!current.next().contains(next)) {
            String allowed = current.next().stream().sorted().map(ReferralService::word).collect(Collectors.joining(" or "));
            throw new InvalidStatusException("A referral that is " + word(current) + " can only move to " + allowed + ", not " + word(next));
        }
        String message = blankToNull(note);
        if (next == ReferralStatus.REJECTED && message == null) {
            throw new FieldValidationException("note", "Tell the referrer why the candidate was not taken forward");
        }
        long hired = next == ReferralStatus.SELECTED ? referrals.countByJobAndStatus(job, ReferralStatus.SELECTED) : 0;
        if (next == ReferralStatus.SELECTED && hired >= job.getOpenings()) {
            throw new ConflictException("All " + job.getOpenings() + " openings for '" + job.getTitle() + "' are filled");
        }
        LocalDateTime now = now();
        referral.moveTo(next, recruiter, message, now);
        events.save(new ReferralEvent(referral, next, findUser(recruiter).getFullname(), message, blankToNull(privateNote), now));
        if (next == ReferralStatus.SELECTED && hired + 1 >= job.getOpenings() && job.getStatus() == JobStatus.PUBLISHED) {
            job.close();
        }
        return ReferralResponse.from(referral);
    }

    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ReferralResponse updateStatus(Long id, String recruiter, String target, String note) {
        return updateStatus(id, recruiter, target, note, null);
    }

    @PreAuthorize("hasRole('RECRUITER')")
    @Transactional(readOnly = true)
    public RecruiterDashboard dashboard() {
        List<Job> all = jobs.searchAll(null, null, org.springframework.data.domain.Pageable.unpaged());
        Map<Long, Map<ReferralStatus, Long>> byJob = new java.util.HashMap<>();
        if (!all.isEmpty()) {
            for (Object[] row : referrals.countByJobAndStatusIn(all.stream().map(Job::getId).toList())) {
                byJob.computeIfAbsent((Long) row[0], k -> new java.util.EnumMap<>(ReferralStatus.class))
                        .put((ReferralStatus) row[1], ((Number) row[2]).longValue());
            }
        }
        List<JobStats> perJob = all.stream().map(j -> {
            Map<ReferralStatus, Long> c = byJob.getOrDefault(j.getId(), Map.of());
            long total = c.values().stream().mapToLong(Long::longValue).sum();
            long selected = c.getOrDefault(ReferralStatus.SELECTED, 0L);
            long rejected = c.getOrDefault(ReferralStatus.REJECTED, 0L);
            long withdrawn = c.getOrDefault(ReferralStatus.WITHDRAWN, 0L);
            return new JobStats(j.getId(), j.getTitle(), j.getDepartment(), j.getStatus().name(), total,
                    total - selected - rejected - withdrawn, selected, rejected);
        }).sorted((a, b) -> Long.compare(b.total(), a.total())).collect(Collectors.toList());
        List<StatusCount> counts = counts(null);
        long total = counts.stream().mapToLong(StatusCount::count).sum();
        long hires = counts.stream().filter(c -> c.status().equals(ReferralStatus.SELECTED.name())).mapToLong(StatusCount::count).sum();
        return new RecruiterDashboard(jobs.countByStatus(JobStatus.PUBLISHED), total, hires, counts, perJob);
    }

    // ---------- helpers ----------

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    private List<ReferralResponse> find(Long referrerId, Long jobId, ReferralStatus status, String search, Integer page, Integer size) {
        return referrals.search(referrerId, jobId, status, Paging.like(search), numberId(search), Paging.of(page, size)).stream()
                .map(ReferralResponse::from).collect(Collectors.toList());
    }

    /** "REF-1042" finds the referral with that number; anything else matches no id. */
    private static Long numberId(String search) {
        if (search == null || !search.trim().matches("(?i)REF-\\d{1,12}")) {
            return -1L;
        }
        return Long.parseLong(search.trim().substring(4)) - 1000;
    }

    private List<StatusCount> counts(Long referrerId) {
        Map<ReferralStatus, Long> by = referrals.countByStatus(referrerId).stream()
                .collect(Collectors.toMap(row -> (ReferralStatus) row[0], row -> ((Number) row[1]).longValue()));
        return Arrays.stream(ReferralStatus.values()).map(s -> new StatusCount(s.name(), by.getOrDefault(s, 0L))).collect(Collectors.toList());
    }

    /**
     * An employee sees the history from their own latest submission on (an earlier, withdrawn one may have been a colleague's) and never a
     * private note.
     */
    private ReferralDetail detail(Referral referral, boolean recruiter) {
        List<ReferralEvent> history = events.findByReferralIdOrderByAtAscIdAsc(referral.getId());
        if (!recruiter) {
            for (int i = history.size() - 1; i > 0; i--) {
                if (history.get(i).getStatus() == ReferralStatus.SUBMITTED) {
                    history = history.subList(i, history.size());
                    break;
                }
            }
        }
        List<OtherReferral> others = !recruiter ? List.of()
                : referrals.findByCandidateEmailAndIdNotOrderBySubmittedAtDesc(referral.getCandidateEmail(), referral.getId()).stream()
                        .map(o -> new OtherReferral(o.getId(), "REF-" + (1000 + o.getId()), o.getJob().getTitle(), o.getStatus().name()))
                        .toList();
        return new ReferralDetail(ReferralResponse.from(referral), history.stream().map(e -> EventResponse.from(e, recruiter)).toList(), others);
    }

    private FileContent resume(Referral referral) {
        return files.findById(referral.getId()).map(f -> new FileContent(referral.getResumeFileName(), f.getData()))
                .orElseThrow(() -> new ResourceNotFoundException("No resume has been uploaded"));
    }

    private static String safeName(String name) {
        String base = name == null ? "" : name.replaceAll("[^A-Za-z0-9._ -]", "_").trim().replaceAll("\\.[A-Za-z0-9]{1,5}$", "");
        if (base.isBlank()) {
            base = "resume";
        }
        return (base.length() > 100 ? base.substring(0, 100) : base) + ".pdf";
    }

    private ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Referral not found with id " + id);
    }

    /** Someone else's referral is reported as missing, so ids reveal nothing. */
    private Referral lockOwn(Long id, String username) {
        Referral referral = referrals.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!referral.getReferrer().getUsername().equals(username)) {
            throw notFound(id);
        }
        return referral;
    }

    private static void requireOpen(Referral referral) {
        if (referral.getStatus().isFinal()) {
            throw new InvalidStatusException("This referral is already " + word(referral.getStatus()) + " and cannot be changed");
        }
    }

    private static String word(ReferralStatus status) {
        return status.name().toLowerCase(Locale.ROOT);
    }

    private User findUser(String username) {
        return users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private ConflictException duplicate(Job job) {
        return new ConflictException("This candidate has already been referred for '" + job.getTitle() + "'");
    }

    private ReferralStatus parse(String value) {
        try {
            return ReferralStatus.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new FieldValidationException("status", "Unknown status '" + value + "'");
        }
    }

    private String blankToNull(String text) {
        return (text == null || text.isBlank()) ? null : text.trim();
    }
}
