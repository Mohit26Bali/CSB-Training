package com.hackathon.referral.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Lob;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

/** The uploaded PDF of one referral, kept apart so that listing referrals never loads files. */
@Entity
@Table(name = "resume_files")
public class ResumeFile {

    @Id
    private Long referralId;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "referral_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Referral referral;

    @Lob
    @Column(nullable = false, length = 5242880)
    private byte[] data;

    @Column(nullable = false)
    private LocalDateTime uploadedAt;

    protected ResumeFile() {
    }

    public ResumeFile(Referral referral, byte[] data, LocalDateTime uploadedAt) {
        this.referral = referral;
        this.data = data;
        this.uploadedAt = uploadedAt;
    }

    public void replace(byte[] data, LocalDateTime at) {
        this.data = data;
        this.uploadedAt = at;
    }

    public byte[] getData() {
        return data;
    }
}
