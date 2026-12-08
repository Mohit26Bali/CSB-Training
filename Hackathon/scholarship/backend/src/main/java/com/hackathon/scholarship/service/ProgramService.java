package com.hackathon.scholarship.service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.scholarship.dto.ProgramRequest;
import com.hackathon.scholarship.dto.ProgramResponse;
import com.hackathon.scholarship.entity.Application;
import com.hackathon.scholarship.entity.ApplicationStatus;
import com.hackathon.scholarship.entity.ScholarshipProgram;
import com.hackathon.scholarship.exception.FieldValidationException;
import com.hackathon.scholarship.exception.ResourceNotFoundException;
import com.hackathon.scholarship.repo.ApplicationRepository;
import com.hackathon.scholarship.repo.ScholarshipProgramRepository;

@Service
public class ProgramService {

    private final ScholarshipProgramRepository programs;
    private final ApplicationRepository applications;
    private final Clock clock;

    public ProgramService(ScholarshipProgramRepository programs, ApplicationRepository applications, Clock clock) {
        this.programs = programs;
        this.applications = applications;
        this.clock = clock;
    }

    /** What a student sees: every active programme, open ones flagged (the deadline may have passed). */
    @Transactional(readOnly = true)
    public List<ProgramResponse> listActive() {
        return listActive(null);
    }

    /** With a username, each programme also carries that student's own application status. */
    @Transactional(readOnly = true)
    public List<ProgramResponse> listActive(String username) {
        LocalDate today = today();
        Map<Long, long[]> counts = counts();
        Map<Long, Application> mine = username == null ? Map.of()
                : applications.ofStudent(username).stream().collect(Collectors.toMap(a -> a.getProgram().getId(), a -> a));
        return programs.findByActiveTrueOrderByDeadlineAsc().stream().map(p -> {
            long[] c = counts.getOrDefault(p.getId(), new long[3]);
            Application own = mine.get(p.getId());
            return ProgramResponse.from(p, today, 0, 0, c[1], c[0] > 0, own == null ? null : own.getStatus().name(), own == null ? null : own.getId());
        }).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('SCHOLARSHIP_ADMIN')")
    @Transactional(readOnly = true)
    public List<ProgramResponse> listAll() {
        LocalDate today = today();
        Map<Long, long[]> counts = counts();
        return programs.findAllByOrderByDeadlineAsc().stream().map(p -> {
            long[] c = counts.getOrDefault(p.getId(), new long[3]);
            return ProgramResponse.from(p, today, c[0], c[1], c[1], c[2] > 0, null, null);
        }).collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('SCHOLARSHIP_ADMIN')")
    @Transactional
    public ProgramResponse create(ProgramRequest request) {
        String name = request.name().trim();
        if (programs.existsByNameIgnoreCase(name)) {
            throw new FieldValidationException("name", "A scholarship with this name already exists");
        }
        LocalDate today = today();
        if (request.deadline().isBefore(today)) {
            throw new FieldValidationException("deadline", "A new scholarship cannot have a deadline in the past");
        }
        ScholarshipProgram program = new ScholarshipProgram(name, clean(request.description()), request.amount(),
                request.deadline(), request.minGpa(), request.maxFamilyIncome());
        program.update(name, clean(request.description()), request.amount(), request.deadline(), request.minGpa(),
                request.maxFamilyIncome(), request.active() == null || request.active());
        program.setAwards(request.awards());
        return ProgramResponse.from(programs.save(program), today, 0, 0, 0, false, null, null);
    }

    /**
     * Once anyone has applied, the minimum CGPA and the income ceiling cannot change: every application was scored under them. The
     * amount, deadline, description and the open switch can, and the number of awards can go up or down but not below the awards given.
     */
    @PreAuthorize("hasRole('SCHOLARSHIP_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ProgramResponse update(Long id, ProgramRequest request) {
        ScholarshipProgram program = programs.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Scholarship not found with id " + id));
        String name = request.name().trim();
        if (!name.equalsIgnoreCase(program.getName()) && programs.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new FieldValidationException("name", "A scholarship with this name already exists");
        }
        long applied = applications.countByProgram(program);
        if (applied > 0) {
            if (request.minGpa().compareTo(program.getMinGpa()) != 0) {
                throw new FieldValidationException("minGpa", "The minimum CGPA cannot change once students have applied: " + applied
                        + (applied == 1 ? " application was" : " applications were") + " scored under it");
            }
            if (request.maxFamilyIncome().compareTo(program.getMaxFamilyIncome()) != 0) {
                throw new FieldValidationException("maxFamilyIncome", "The income ceiling cannot change once students have applied: " + applied
                        + (applied == 1 ? " application was" : " applications were") + " scored under it");
            }
        }
        long given = applications.countByProgramAndStatus(program, ApplicationStatus.APPROVED);
        if (request.awards() != null && request.awards() < given) {
            throw new FieldValidationException("awards", given + " awards have already been given, so the number cannot be below " + given);
        }
        program.update(name, clean(request.description()), request.amount(), request.deadline(), request.minGpa(),
                request.maxFamilyIncome(), request.active() == null ? program.isActive() : request.active());
        program.setAwards(request.awards());
        long total = applications.countByProgram(program);
        return ProgramResponse.from(program, today(), total, given, given, total > 0, null, null);
    }

    /** Per programme: [live applications, approved, all applications including withdrawn]. */
    private Map<Long, long[]> counts() {
        Map<Long, long[]> counts = new HashMap<>();
        for (Object[] row : applications.statsRows()) {
            long[] c = counts.computeIfAbsent((Long) row[0], k -> new long[3]);
            long n = (Long) row[2];
            c[2] += n;
            if (row[1] != ApplicationStatus.WITHDRAWN) {
                c[0] += n;
            }
            if (row[1] == ApplicationStatus.APPROVED) {
                c[1] += n;
            }
        }
        return counts;
    }

    private LocalDate today() {
        return LocalDate.now(clock);
    }

    private String clean(String text) {
        return (text == null || text.isBlank()) ? null : text.trim();
    }
}
