package com.hackathon.scholarship.service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.scholarship.dto.ApplicationRequest;
import com.hackathon.scholarship.dto.ApplicationResponse;
import com.hackathon.scholarship.dto.ProgramStats;
import com.hackathon.scholarship.dto.Statistics;
import com.hackathon.scholarship.entity.Application;
import com.hackathon.scholarship.entity.ApplicationStatus;
import com.hackathon.scholarship.entity.ScholarshipProgram;
import com.hackathon.scholarship.entity.User;
import com.hackathon.scholarship.exception.BusinessRuleException;
import com.hackathon.scholarship.exception.ConflictException;
import com.hackathon.scholarship.exception.FieldValidationException;
import com.hackathon.scholarship.exception.ForbiddenActionException;
import com.hackathon.scholarship.exception.InvalidStatusException;
import com.hackathon.scholarship.exception.ResourceNotFoundException;
import com.hackathon.scholarship.repo.ApplicationRepository;
import com.hackathon.scholarship.repo.ScholarshipProgramRepository;
import com.hackathon.scholarship.repo.UserRepository;

/**
 * Applications. Applying and deciding both lock the scholarship's row first, so the number of awards can never be passed and the
 * criteria can never change under an application that is being scored.
 */
@Service
public class ApplicationService {

    private final ApplicationRepository applications;
    private final ScholarshipProgramRepository programs;
    private final UserRepository users;
    private final Clock clock;

    public ApplicationService(ApplicationRepository applications, ScholarshipProgramRepository programs, UserRepository users, Clock clock) {
        this.applications = applications;
        this.programs = programs;
        this.users = users;
        this.clock = clock;
    }

    // ---------- student ----------

    /** Applies, or applies again after withdrawing: the same row is reused, with the new details, waiting again. */
    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ApplicationResponse apply(String username, ApplicationRequest request) {
        User student = users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
        ScholarshipProgram program = programs.findByIdForUpdate(request.programId())
                .orElseThrow(() -> new FieldValidationException("programId", "That scholarship does not exist"));
        LocalDateTime now = now();
        LocalDate today = now.toLocalDate();
        if (!program.isActive()) {
            throw new BusinessRuleException("'" + program.getName() + "' is not accepting applications");
        }
        if (program.getDeadline().isBefore(today)) {
            throw new BusinessRuleException("Applications for '" + program.getName() + "' closed on " + program.getDeadline());
        }
        Application existing = applications.findByStudentAndProgram(student, program).orElse(null);
        if (existing != null && existing.getStatus() != ApplicationStatus.WITHDRAWN) {
            throw new ConflictException("You have already applied for '" + program.getName() + "'");
        }
        int score = EligibilityCalculator.score(request.gpa(), request.annualFamilyIncome(), program);
        boolean meets = EligibilityCalculator.meetsCriteria(request.gpa(), request.annualFamilyIncome(), program);
        try {
            if (existing != null) {
                existing.resubmit(request.gpa(), request.annualFamilyIncome(), request.course().trim(), request.yearOfStudy(),
                        request.statement().trim(), score, meets, now);
                return ApplicationResponse.from(applications.saveAndFlush(existing));
            }
            Application application = new Application(student, program, request.gpa(), request.annualFamilyIncome(),
                    request.course().trim(), request.yearOfStudy(), request.statement().trim(), score, meets);
            application.setSubmittedAtNow(now);
            return ApplicationResponse.from(applications.saveAndFlush(application));
        } catch (DataIntegrityViolationException ex) { // two clicks at once: the unique constraint decided
            throw new ConflictException("You have already applied for '" + program.getName() + "'");
        }
    }

    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(readOnly = true)
    public List<ApplicationResponse> myApplications(String username) {
        return myApplications(username, null, null);
    }

    /** Newest first. page (from 0) and size (1 to 100) are optional. */
    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(readOnly = true)
    public List<ApplicationResponse> myApplications(String username, Integer page, Integer size) {
        User student = users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
        return inOrder(applications.mineIds(student, Paging.of(page, size))).stream().map(ApplicationResponse::from).collect(Collectors.toList());
    }

    /** A student takes back an application that is still waiting. They may apply again while the scholarship is open. */
    @PreAuthorize("hasRole('STUDENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ApplicationResponse withdraw(String username, Long id, String reason) {
        Application application = applications.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found with id " + id));
        if (!application.getStudent().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only withdraw your own application");
        }
        if (application.getStatus() != ApplicationStatus.SUBMITTED) {
            throw new InvalidStatusException("Only an application that is still waiting can be withdrawn; this one is "
                    + application.getStatus().name().toLowerCase(Locale.ROOT));
        }
        application.withdraw(clean(reason), now());
        return ApplicationResponse.from(application);
    }

    // ---------- admin ----------

    @PreAuthorize("hasRole('SCHOLARSHIP_ADMIN')")
    @Transactional(readOnly = true)
    public List<ApplicationResponse> list(Long programId, ApplicationStatus status, String search) {
        return list(programId, status, search, null, null, null);
    }

    /** sort is newest (default), oldest or score. search matches the student's name or username, the course or the scholarship. */
    @PreAuthorize("hasRole('SCHOLARSHIP_ADMIN')")
    @Transactional(readOnly = true)
    public List<ApplicationResponse> list(Long programId, ApplicationStatus status, String search, String sort, Integer page, Integer size) {
        return inOrder(applications.adminIds(programId, status, Paging.like(search), parseSort(sort), Paging.of(page, size))).stream()
                .map(ApplicationResponse::from).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('SCHOLARSHIP_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ApplicationResponse approve(Long id, String admin, String reason) {
        return decide(id, ApplicationStatus.APPROVED, admin, reason);
    }

    @PreAuthorize("hasRole('SCHOLARSHIP_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ApplicationResponse reject(Long id, String admin, String reason) {
        return decide(id, ApplicationStatus.REJECTED, admin, reason);
    }

    /** Counts, scores and awards from grouped SQL. total counts live applications; withdrawn ones are counted apart. */
    @PreAuthorize("hasRole('SCHOLARSHIP_ADMIN')")
    @Transactional(readOnly = true)
    public Statistics statistics() {
        Map<Long, Map<ApplicationStatus, Object[]>> rows = new HashMap<>();
        for (Object[] row : applications.statsRows()) {
            rows.computeIfAbsent((Long) row[0], k -> new HashMap<>()).put((ApplicationStatus) row[1], row);
        }
        List<ProgramStats> perProgram = programs.findAllByOrderByDeadlineAsc().stream().map(p -> {
            Map<ApplicationStatus, Object[]> byStatus = rows.getOrDefault(p.getId(), Map.of());
            long live = 0;
            long scoreSum = 0;
            for (ApplicationStatus s : ApplicationStatus.values()) {
                if (s != ApplicationStatus.WITHDRAWN && byStatus.containsKey(s)) {
                    live += (Long) byStatus.get(s)[2];
                    scoreSum += (Long) byStatus.get(s)[3];
                }
            }
            double average = live == 0 ? 0 : (double) scoreSum / live;
            Object[] approvedRow = byStatus.get(ApplicationStatus.APPROVED);
            BigDecimal awarded = approvedRow == null ? BigDecimal.ZERO : (BigDecimal) approvedRow[4];
            return new ProgramStats(p.getId(), p.getName(), live, countOf(byStatus, ApplicationStatus.SUBMITTED), countOf(byStatus, ApplicationStatus.APPROVED),
                    countOf(byStatus, ApplicationStatus.REJECTED), Math.round(average * 10) / 10.0, awarded,
                    countOf(byStatus, ApplicationStatus.WITHDRAWN), p.getAwards());
        }).collect(Collectors.toList());
        long total = perProgram.stream().mapToLong(ProgramStats::total).sum();
        long submitted = perProgram.stream().mapToLong(ProgramStats::submitted).sum();
        long approved = perProgram.stream().mapToLong(ProgramStats::approved).sum();
        long rejected = perProgram.stream().mapToLong(ProgramStats::rejected).sum();
        long withdrawn = perProgram.stream().mapToLong(ProgramStats::withdrawn).sum();
        double rate = (approved + rejected) == 0 ? 0 : (double) approved / (approved + rejected);
        BigDecimal awarded = perProgram.stream().map(ProgramStats::awardedAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Statistics(total, submitted, approved, rejected, Math.round(rate * 1000) / 1000.0, awarded, perProgram, withdrawn,
                applications.oldestWaiting());
    }

    // ---------- helpers ----------

    private static long countOf(Map<ApplicationStatus, Object[]> byStatus, ApplicationStatus status) {
        Object[] row = byStatus.get(status);
        return row == null ? 0 : (Long) row[2];
    }

    private ApplicationResponse decide(Long id, ApplicationStatus decision, String admin, String reason) {
        if (reason == null || reason.isBlank()) {
            throw new FieldValidationException("reason", "A reason is required for the decision");
        }
        Application application = applications.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found with id " + id));
        if (application.getStatus() != ApplicationStatus.SUBMITTED) {
            throw new InvalidStatusException("This application is already " + application.getStatus().name().toLowerCase(Locale.ROOT)
                    + " and cannot be decided again");
        }
        BigDecimal awarded = null;
        if (decision == ApplicationStatus.APPROVED) {
            ScholarshipProgram program = programs.findByIdForUpdate(application.getProgram().getId()).orElseThrow();
            if (program.getAwards() != null && applications.countByProgramAndStatus(program, ApplicationStatus.APPROVED) >= program.getAwards()) {
                throw new ConflictException("All " + program.getAwards() + " awards for '" + program.getName() + "' have already been given");
            }
            awarded = program.getAmount();
        }
        application.decide(decision, admin, reason.trim(), awarded, now());
        return ApplicationResponse.from(application);
    }

    private LocalDateTime now() {
        // the database keeps microseconds, so a time read back must equal the one we hold
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    private static String clean(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    private static String parseSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return "newest";
        }
        String value = sort.trim().toLowerCase(Locale.ROOT);
        if (!List.of("newest", "oldest", "score").contains(value)) {
            throw new FieldValidationException("sort", "Choose one of: newest, oldest, score");
        }
        return value;
    }

    private List<Application> inOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Application> byId = applications.findByIdIn(ids).stream().collect(Collectors.toMap(Application::getId, a -> a));
        return ids.stream().map(byId::get).collect(Collectors.toList());
    }
}
