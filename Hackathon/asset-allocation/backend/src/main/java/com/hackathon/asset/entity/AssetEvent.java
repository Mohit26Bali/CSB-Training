package com.hackathon.asset.entity;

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
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** One line of an asset's change log: who did what, when, and the details (for an edit, each field with its old and new value). */
@Entity
@Table(name = "asset_events", indexes = @Index(name = "idx_asset_events_asset", columnList = "asset_id, happened_at"))
public class AssetEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "asset_id", nullable = false)
    private Asset asset;

    @Column(name = "happened_at", nullable = false)
    private LocalDateTime happenedAt;

    @Column(nullable = false, length = 60)
    private String actor;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 30)
    private EventType type;

    @Column(length = 500)
    private String detail;

    protected AssetEvent() {
    }

    public AssetEvent(Asset asset, EventType type, String actor, String detail, LocalDateTime at) {
        this.asset = asset;
        this.type = type;
        this.actor = actor;
        this.detail = detail == null ? null : (detail.length() > 500 ? detail.substring(0, 497) + "..." : detail);
        this.happenedAt = at;
    }

    public Long getId() {
        return id;
    }

    public Asset getAsset() {
        return asset;
    }

    public LocalDateTime getHappenedAt() {
        return happenedAt;
    }

    public String getActor() {
        return actor;
    }

    public EventType getType() {
        return type;
    }

    public String getDetail() {
        return detail;
    }
}
