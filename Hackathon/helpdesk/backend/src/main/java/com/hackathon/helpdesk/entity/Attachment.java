package com.hackathon.helpdesk.entity;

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
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** A screenshot or log on a ticket, kept in the database and readable only by its requester and support agents. */
@Entity
@Table(name = "ticket_attachments")
public class Attachment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ticket_id", nullable = false)
    private Ticket ticket;

    @Column(nullable = false, length = 100)
    private String fileName;

    @Column(nullable = false, length = 40)
    private String contentType;

    @Column(nullable = false)
    private long size;

    @Lob
    @Basic(fetch = FetchType.LAZY)
    @Column(nullable = false, length = 5 * 1024 * 1024)
    private byte[] data;

    @Column(nullable = false, length = 60)
    private String addedBy;

    @Column(nullable = false)
    private LocalDateTime addedAt;

    protected Attachment() {
    }

    public Attachment(Ticket ticket, String fileName, String contentType, byte[] data, String addedBy, LocalDateTime at) {
        this.ticket = ticket;
        this.fileName = fileName;
        this.contentType = contentType;
        this.size = data.length;
        this.data = data;
        this.addedBy = addedBy;
        this.addedAt = at;
    }

    public Long getId() {
        return id;
    }

    public Ticket getTicket() {
        return ticket;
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
