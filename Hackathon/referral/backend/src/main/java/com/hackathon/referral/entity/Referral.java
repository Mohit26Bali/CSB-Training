package com.hackathon.referral.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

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
import jakarta.persistence.UniqueConstraint;

/** One candidate referred for one job. The unique constraint stops the same candidate being referred twice for a job. */
@Entity
@Table(name = "referrals", uniqueConstraints = @UniqueConstraint(columnNames = { "job_id", "candidate_email" }))
public class Referral {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "job_id", nullable = false)
    private Job job;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "referrer_id", nullable = false)
    private User referrer;

    @Column(nullable = false, length = 100)
    private String candidateName;

    /** Stored in lower case, so "A@x.com" and "a@x.com" are the same candidate. */
    @Column(name = "candidate_email", nullable = false, length = 150)
    private String candidateEmail;

    @Column(length = 20)
    private String candidatePhone;

    @Column(length = 300)
    private String resumeUrl;

    @Column(length = 500)
    private String notes;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 10)
    private ReferralStatus status = ReferralStatus.SUBMITTED;

    @Column(nullable = false)
    private LocalDateTime submittedAt = LocalDateTime.now();

    private String updatedBy;

    private LocalDateTime updatedAt;

    @Column(length = 255)
    private String statusNote;

    /** When the referrer confirmed that the candidate agreed. Empty for referrals made before this was asked. */
    private LocalDateTime consentAt;

    /** The name of the uploaded resume, if any; the file itself is in resume_files. */
    @Column(length = 120)
    private String resumeFileName;

    protected Referral() {
    }

    public Referral(Job job, User referrer, String candidateName, String candidateEmail, String candidatePhone,
                    String resumeUrl, String notes) {
        this.job = job;
        this.referrer = referrer;
        this.candidateName = candidateName;
        this.candidateEmail = candidateEmail;
        this.candidatePhone = candidatePhone;
        this.resumeUrl = resumeUrl;
        this.notes = notes;
    }

    public void moveTo(ReferralStatus next, String recruiter, String note) {
        moveTo(next, recruiter, note, LocalDateTime.now());
    }

    /** The note is the message shown to the referrer. Private notes live only in the history. */
    public void moveTo(ReferralStatus next, String actor, String note, LocalDateTime now) {
        this.status = next;
        this.updatedBy = actor;
        this.updatedAt = now;
        this.statusNote = note;
    }

    /** A withdrawn referral starts again, possibly from another employee. */
    public void restart(User referrer, String candidateName, String candidatePhone, String resumeUrl, String notes, LocalDateTime now) {
        this.referrer = referrer;
        this.candidateName = candidateName;
        this.candidatePhone = candidatePhone;
        this.resumeUrl = resumeUrl;
        this.notes = notes;
        this.status = ReferralStatus.SUBMITTED;
        this.submittedAt = now;
        this.updatedBy = null;
        this.updatedAt = null;
        this.statusNote = null;
        this.resumeFileName = null;
    }

    public LocalDateTime getConsentAt() {
        return consentAt;
    }

    public void setConsentAt(LocalDateTime consentAt) {
        this.consentAt = consentAt;
    }

    public String getResumeFileName() {
        return resumeFileName;
    }

    public void setResumeFileName(String resumeFileName) {
        this.resumeFileName = resumeFileName;
    }

    public Long getId() {
        return id;
    }

    public Job getJob() {
        return job;
    }

    public User getReferrer() {
        return referrer;
    }

    public String getCandidateName() {
        return candidateName;
    }

    public String getCandidateEmail() {
        return candidateEmail;
    }

    public String getCandidatePhone() {
        return candidatePhone;
    }

    public String getResumeUrl() {
        return resumeUrl;
    }

    public String getNotes() {
        return notes;
    }

    public ReferralStatus getStatus() {
        return status;
    }

    public LocalDateTime getSubmittedAt() {
        return submittedAt;
    }

    public void setSubmittedAt(LocalDateTime submittedAt) {
        this.submittedAt = submittedAt;
    }

    public String getUpdatedBy() {
        return updatedBy;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public String getStatusNote() {
        return statusNote;
    }
}
