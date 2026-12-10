package com.hackathon.appointment.entity;

import java.time.LocalTime;

import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import jakarta.persistence.*;

/** One block of a provider's usual week: on this day, from and to, cut into slots of this length. */
@Entity
@Table(name = "weekly_hours")
public class WeeklyHour {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "provider_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Provider provider;

    /** 1 is Monday, 7 is Sunday. */
    @Column(nullable = false)
    private int dayOfWeek;

    @Column(nullable = false)
    private LocalTime fromTime;

    @Column(nullable = false)
    private LocalTime toTime;

    @Column(nullable = false)
    private int minutes;

    protected WeeklyHour() {
    }

    public WeeklyHour(Provider provider, int dayOfWeek, LocalTime fromTime, LocalTime toTime, int minutes) {
        this.provider = provider;
        this.dayOfWeek = dayOfWeek;
        this.fromTime = fromTime;
        this.toTime = toTime;
        this.minutes = minutes;
    }

    public int getDayOfWeek() {
        return dayOfWeek;
    }

    public LocalTime getFromTime() {
        return fromTime;
    }

    public LocalTime getToTime() {
        return toTime;
    }

    public int getMinutes() {
        return minutes;
    }
}
