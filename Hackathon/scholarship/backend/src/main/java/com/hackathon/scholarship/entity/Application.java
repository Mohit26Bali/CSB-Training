package com.hackathon.scholarship.entity;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import jakarta.persistence.UniqueConstraint;

/** One student's application to one scholarship. The unique constraint is the last line of defence against applying twice. */
@Entity
@Table(name = "applications", uniqueConstraints = @UniqueConstraint(columnNames = { "student_id", "program_id" }))
public class Application {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private User student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "program_id", nullable = false)
    private ScholarshipProgram program;

    @Column(nullable = false, precision = 4, scale = 2)
    private BigDecimal gpa;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal annualFamilyIncome;

    @Column(nullable = false, length = 100)
    private String course;

    @Column(nullable = false)
    private int yearOfStudy;

    @Column(nullable = false, length = 1000)
    private String statement;

    /** 0 to 100, worked out when the application is submitted (see EligibilityCalculator). */
    @Column(nullable = false)
    private int eligibilityScore;

    @Column(nullable = false)
    private boolean meetsCriteria;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 10)
    private ApplicationStatus status = ApplicationStatus.SUBMITTED;

    @Column(nullable = false)
    private LocalDateTime submittedAt = LocalDateTime.now();

    private String decidedBy;

    private LocalDateTime decidedAt;

    @Column(length = 500)
    private String decisionReason;

    /** What the scholarship paid out when this application was approved, so a later change to the amount does not rewrite it. */
    @Column(precision = 12, scale = 2)
    private BigDecimal awardedAmount;

    /** Set when the student withdrew while waiting; cleared if they apply again. */
    private LocalDateTime withdrawnAt;

    @Column(length = 300)
    private String withdrawReason;

    /** How many times this student has withdrawn this application. */
    private Integer withdrawals;

    protected Application() {
    }

    public Application(User student, ScholarshipProgram program, BigDecimal gpa, BigDecimal annualFamilyIncome,
                       String course, int yearOfStudy, String statement, int eligibilityScore, boolean meetsCriteria) {
        this.student = student;
        this.program = program;
        this.gpa = gpa;
        this.annualFamilyIncome = annualFamilyIncome;
        this.course = course;
        this.yearOfStudy = yearOfStudy;
        this.statement = statement;
        this.eligibilityScore = eligibilityScore;
        this.meetsCriteria = meetsCriteria;
    }

    public void decide(ApplicationStatus decision, String adminUsername, String reason) {
        decide(decision, adminUsername, reason, null, LocalDateTime.now());
    }

    /** awarded is the programme's amount at this moment, kept only for an approval. */
    public void decide(ApplicationStatus decision, String adminUsername, String reason, BigDecimal awarded, LocalDateTime now) {
        this.status = decision;
        this.decidedBy = adminUsername;
        this.decidedAt = now;
        this.decisionReason = reason;
        this.awardedAmount = decision == ApplicationStatus.APPROVED ? awarded : null;
    }

    public void withdraw(String reason, LocalDateTime now) {
        this.status = ApplicationStatus.WITHDRAWN;
        this.withdrawnAt = now;
        this.withdrawReason = reason;
        this.withdrawals = getWithdrawals() + 1;
    }

    /** Applying again after a withdrawal: the same row, with the new details, waiting again. */
    public void resubmit(BigDecimal gpa, BigDecimal annualFamilyIncome, String course, int yearOfStudy, String statement,
                         int eligibilityScore, boolean meetsCriteria, LocalDateTime now) {
        this.gpa = gpa;
        this.annualFamilyIncome = annualFamilyIncome;
        this.course = course;
        this.yearOfStudy = yearOfStudy;
        this.statement = statement;
        this.eligibilityScore = eligibilityScore;
        this.meetsCriteria = meetsCriteria;
        this.status = ApplicationStatus.SUBMITTED;
        this.submittedAt = now;
        this.withdrawnAt = null;
        this.withdrawReason = null;
    }

    public void setSubmittedAtNow(LocalDateTime now) {
        this.submittedAt = now;
    }

    public BigDecimal getAwardedAmount() {
        return awardedAmount;
    }

    public void setAwardedAmount(BigDecimal awardedAmount) {
        this.awardedAmount = awardedAmount;
    }

    public LocalDateTime getWithdrawnAt() {
        return withdrawnAt;
    }

    public String getWithdrawReason() {
        return withdrawReason;
    }

    public int getWithdrawals() {
        return withdrawals == null ? 0 : withdrawals;
    }

    public Long getId() {
        return id;
    }

    public User getStudent() {
        return student;
    }

    public ScholarshipProgram getProgram() {
        return program;
    }

    public BigDecimal getGpa() {
        return gpa;
    }

    public BigDecimal getAnnualFamilyIncome() {
        return annualFamilyIncome;
    }

    public String getCourse() {
        return course;
    }

    public int getYearOfStudy() {
        return yearOfStudy;
    }

    public String getStatement() {
        return statement;
    }

    public int getEligibilityScore() {
        return eligibilityScore;
    }

    public boolean isMeetsCriteria() {
        return meetsCriteria;
    }

    public ApplicationStatus getStatus() {
        return status;
    }

    public LocalDateTime getSubmittedAt() {
        return submittedAt;
    }

    public void setSubmittedAt(LocalDateTime submittedAt) {
        this.submittedAt = submittedAt;
    }

    public String getDecidedBy() {
        return decidedBy;
    }

    public LocalDateTime getDecidedAt() {
        return decidedAt;
    }

    public void setDecidedAt(LocalDateTime decidedAt) {
        this.decidedAt = decidedAt;
    }

    public String getDecisionReason() {
        return decisionReason;
    }
}
