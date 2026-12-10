package com.hackathon.expense.entity;

import java.time.LocalDateTime;

import jakarta.persistence.Basic;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Lob;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

/** The proof for a claim: one file, kept in the database, readable only by the claim's owner and managers. */
@Entity
@Table(name = "expense_receipts")
public class Receipt {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "expense_id", nullable = false, unique = true)
    private Expense expense;

    @Column(nullable = false, length = 100)
    private String fileName;

    @Column(nullable = false, length = 40)
    private String contentType;

    @Lob
    @Basic(fetch = FetchType.LAZY)
    @Column(nullable = false, length = 5 * 1024 * 1024)
    private byte[] data;

    @Column(nullable = false)
    private LocalDateTime uploadedAt;

    protected Receipt() {
    }

    public Receipt(Expense expense) {
        this.expense = expense;
    }

    public void replace(String fileName, String contentType, byte[] data, LocalDateTime at) {
        this.fileName = fileName;
        this.contentType = contentType;
        this.data = data;
        this.uploadedAt = at;
    }

    public String getFileName() {
        return fileName;
    }

    public String getContentType() {
        return contentType;
    }

    public byte[] getData() {
        return data;
    }
}
