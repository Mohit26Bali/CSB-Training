package com.hackathon.warranty.entity;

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

/** The proof of purchase of one product, kept apart so that listing products never loads files. */
@Entity
@Table(name = "receipt_files")
public class ReceiptFile {

    @Id
    private Long productId;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Product product;

    @Lob
    @Column(nullable = false, length = 5242880)
    private byte[] data;

    @Column(nullable = false, length = 40)
    private String contentType;

    @Column(nullable = false)
    private LocalDateTime uploadedAt;

    protected ReceiptFile() {
    }

    public ReceiptFile(Product product, byte[] data, String contentType, LocalDateTime uploadedAt) {
        this.product = product;
        replace(data, contentType, uploadedAt);
    }

    public final void replace(byte[] data, String contentType, LocalDateTime at) {
        this.data = data;
        this.contentType = contentType;
        this.uploadedAt = at;
    }

    public byte[] getData() {
        return data;
    }

    public String getContentType() {
        return contentType;
    }
}
