package com.hackathon.appointment.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.appointment.dto.PracticeBodies.Block;
import com.hackathon.appointment.dto.PracticeBodies.Blocked;
import com.hackathon.appointment.dto.PracticeBodies.Generated;
import com.hackathon.appointment.dto.PracticeBodies.Hour;
import com.hackathon.appointment.entity.Appointment;
import com.hackathon.appointment.entity.BlockedDay;
import com.hackathon.appointment.entity.Provider;
import com.hackathon.appointment.entity.Slot;
import com.hackathon.appointment.entity.WeeklyHour;
import com.hackathon.appointment.exception.ConflictException;
import com.hackathon.appointment.exception.FieldValidationException;
import com.hackathon.appointment.exception.ResourceNotFoundException;
import com.hackathon.appointment.repo.AppointmentRepository;
import com.hackathon.appointment.repo.BlockedDayRepository;
import com.hackathon.appointment.repo.ProviderRepository;
import com.hackathon.appointment.repo.SlotRepository;
import com.hackathon.appointment.repo.WeeklyHourRepository;

/** A provider's usual week, and the days they are away. Both lock the provider row, like creating slots by hand. */
@Service
public class ScheduleService {

    private final ProviderRepository providers;
    private final SlotRepository slots;
    private final AppointmentRepository appointments;
    private final WeeklyHourRepository hours;
    private final BlockedDayRepository blockedDays;
    private final NoticeService notices;
    private final Clock clock;

    public ScheduleService(ProviderRepository providers, SlotRepository slots, AppointmentRepository appointments, WeeklyHourRepository hours,
                           BlockedDayRepository blockedDays, NoticeService notices, Clock clock) {
        this.providers = providers;
        this.slots = slots;
        this.appointments = appointments;
        this.hours = hours;
        this.blockedDays = blockedDays;
        this.notices = notices;
        this.clock = clock;
    }

    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(readOnly = true)
    public List<Hour> hours(String username) {
        return hours.findByProviderOrderByDayOfWeekAscFromTimeAsc(own(username)).stream()
                .map(h -> new Hour(h.getDayOfWeek(), h.getFromTime(), h.getToTime(), h.getMinutes())).toList();
    }

    /** Replaces the whole week. Slots already created are not touched. */
    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public List<Hour> saveHours(String username, List<Hour> week) {
        Provider provider = lock(username);
        for (int i = 0; i < week.size(); i++) {
            Hour a = week.get(i);
            if (!a.toTime().isAfter(a.fromTime())) {
                throw new FieldValidationException("hours", "Each block must end after it starts");
            }
            if (a.fromTime().plusMinutes(a.minutes()).isAfter(a.toTime())) {
                throw new FieldValidationException("hours", "Each block must be at least one slot long");
            }
            for (int j = 0; j < i; j++) {
                Hour b = week.get(j);
                if (a.dayOfWeek().equals(b.dayOfWeek()) && a.fromTime().isBefore(b.toTime()) && b.fromTime().isBefore(a.toTime())) {
                    throw new FieldValidationException("hours", "Two blocks on the same day overlap");
                }
            }
        }
        hours.deleteByProvider(provider);
        hours.flush();
        hours.saveAll(week.stream().map(h -> new WeeklyHour(provider, h.dayOfWeek(), h.fromTime(), h.toTime(), h.minutes())).toList());
        return week;
    }

    /** Makes the slots of the usual week for the coming weeks, leaving out what exists, what is past and blocked days. */
    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Generated generate(String username, int weeks) {
        Provider provider = lock(username);
        List<WeeklyHour> week = hours.findByProviderOrderByDayOfWeekAscFromTimeAsc(provider);
        if (week.isEmpty()) {
            throw new ConflictException("Save your weekly hours first");
        }
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate last = now.toLocalDate().plusDays(Math.min(weeks * 7 - 1, AppointmentService.MAX_DAYS_AHEAD));
        List<Slot> made = new ArrayList<>();
        int skipped = 0;
        for (LocalDate day = now.toLocalDate(); !day.isAfter(last); day = day.plusDays(1)) {
            if (blockedDays.existsByProviderAndDate(provider, day)) {
                continue;
            }
            for (WeeklyHour h : week) {
                if (h.getDayOfWeek() != day.getDayOfWeek().getValue()) {
                    continue;
                }
                for (LocalTime t = h.getFromTime(); !t.plusMinutes(h.getMinutes()).isAfter(h.getToTime()) && !t.plusMinutes(h.getMinutes()).isBefore(t);
                        t = t.plusMinutes(h.getMinutes())) {
                    LocalDateTime start = day.atTime(t);
                    LocalDateTime end = start.plusMinutes(h.getMinutes());
                    if (!start.isAfter(now) || slots.countOverlapping(provider, start, end) > 0) {
                        skipped++;
                    } else {
                        made.add(new Slot(provider, start, end));
                    }
                }
            }
        }
        slots.saveAll(made);
        return new Generated(made.size(), skipped);
    }

    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(readOnly = true)
    public List<Blocked> blocked(String username) {
        return blockedDays.findByProviderAndDateGreaterThanEqualOrderByDate(own(username), LocalDate.now(clock)).stream()
                .map(b -> new Blocked(b.getId(), b.getDate(), b.getReason(), 0)).toList();
    }

    /** Blocks a day: open slots are withdrawn, and anyone booked is cancelled with the reason and told. */
    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Blocked block(String username, Block body) {
        Provider provider = lock(username);
        LocalDateTime now = LocalDateTime.now(clock);
        if (body.date().isBefore(now.toLocalDate())) {
            throw new FieldValidationException("date", "That day has passed");
        }
        if (blockedDays.existsByProviderAndDate(provider, body.date())) {
            throw new ConflictException("That day is already blocked");
        }
        String reason = body.reason().trim();
        int cancelled = 0;
        for (Slot open : slots.findOpenFor(provider, body.date().atStartOfDay(), body.date().plusDays(1).atStartOfDay())) {
            Slot slot = slots.findByIdForUpdate(open.getId()).orElseThrow();
            if (!slot.getStartTime().isAfter(now)) {
                continue;
            }
            Appointment live = appointments.findFirstBySlotAndStatusIn(slot, AppointmentService.LIVE).orElse(null);
            if (live != null) {
                live.cancel(username, reason, now);
                notices.tell(live.getCustomer(), live, provider.getUser().getFullname() + " cancelled " + NoticeService.when(slot.getStartTime()) + ": " + reason);
                cancelled++;
            }
            slot.close();
        }
        BlockedDay day = blockedDays.save(new BlockedDay(provider, body.date(), reason));
        return new Blocked(day.getId(), day.getDate(), day.getReason(), cancelled);
    }

    /** Allows slots on the day again. The withdrawn ones do not come back. */
    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional
    public void unblock(String username, Long id) {
        BlockedDay day = blockedDays.findById(id).filter(b -> b.getProvider().getUser().getUsername().equals(username))
                .orElseThrow(() -> new ResourceNotFoundException("Blocked day " + id + " not found"));
        blockedDays.delete(day);
    }

    private Provider own(String username) {
        return providers.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("Profile not found"));
    }

    private Provider lock(String username) {
        return providers.findByUsernameForUpdate(username).orElseThrow(() -> new ResourceNotFoundException("Profile not found"));
    }
}
