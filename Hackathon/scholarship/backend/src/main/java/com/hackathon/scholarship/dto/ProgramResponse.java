package com.hackathon.scholarship.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

import com.hackathon.scholarship.entity.ScholarshipProgram;

/**
 * applicationCount and approvedCount are only filled in for admins (0 for students). awards is how many awards can be given (null: no
 * limit) and awardsLeft how many are still free (null with no limit). criteriaLocked is true once anyone has applied, from when the
 * minimum CGPA and the income ceiling can no longer change. myStatus and myApplicationId describe the signed-in student's own
 * application (null when there is none or for an admin).
 */
public record ProgramResponse(Long id, String name, String description, BigDecimal amount, LocalDate deadline,
                              BigDecimal minGpa, BigDecimal maxFamilyIncome, boolean active, boolean open,
                              long applicationCount, long approvedCount, Integer awards, Long awardsLeft,
                              boolean criteriaLocked, String myStatus, Long myApplicationId) {

    public static ProgramResponse from(ScholarshipProgram p, LocalDate today, long applications, long approved) {
        return from(p, today, applications, approved, approved, applications > 0, null, null);
    }

    /** approvedAwards is the number of awards given, for the awards left. */
    public static ProgramResponse from(ScholarshipProgram p, LocalDate today, long applications, long approved, long approvedAwards,
                                       boolean criteriaLocked, String myStatus, Long myApplicationId) {
        return new ProgramResponse(p.getId(), p.getName(), p.getDescription(), p.getAmount(), p.getDeadline(),
                p.getMinGpa(), p.getMaxFamilyIncome(), p.isActive(), p.isOpen(today), applications, approved, p.getAwards(),
                p.getAwards() == null ? null : Math.max(0, p.getAwards() - approvedAwards), criteriaLocked, myStatus, myApplicationId);
    }
}
