package com.hackathon.appointment.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.appointment.dto.PracticeBodies.AdminProvider;
import com.hackathon.appointment.dto.PracticeBodies.NewProvider;
import com.hackathon.appointment.entity.Appointment;
import com.hackathon.appointment.entity.Provider;
import com.hackathon.appointment.entity.Role;
import com.hackathon.appointment.entity.User;
import com.hackathon.appointment.exception.DuplicateUsernameException;
import com.hackathon.appointment.exception.ResourceNotFoundException;
import com.hackathon.appointment.repo.AppointmentRepository;
import com.hackathon.appointment.repo.ProviderRepository;
import com.hackathon.appointment.repo.SlotRepository;
import com.hackathon.appointment.repo.UserRepository;

/** The practice administrator: who the providers are. Slot management is in AppointmentService. */
@Service
public class AdminService {

    private static final LocalDateTime FAR = LocalDateTime.of(2100, 1, 1, 0, 0);

    private final ProviderRepository providers;
    private final UserRepository users;
    private final AppointmentRepository appointments;
    private final SlotRepository slots;
    private final NoticeService notices;
    private final PasswordEncoder encoder;
    private final Clock clock;

    public AdminService(ProviderRepository providers, UserRepository users, AppointmentRepository appointments, SlotRepository slots,
                        NoticeService notices, PasswordEncoder encoder, Clock clock) {
        this.providers = providers;
        this.users = users;
        this.appointments = appointments;
        this.slots = slots;
        this.notices = notices;
        this.encoder = encoder;
        this.clock = clock;
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public List<AdminProvider> providers() {
        LocalDateTime now = LocalDateTime.now(clock);
        return providers.findAllByOrderByIdAsc().stream().map(p -> view(p, now)).toList();
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public AdminProvider create(NewProvider body) {
        String username = body.username().trim().toLowerCase(java.util.Locale.ROOT);
        if (users.existsByUsername(username)) {
            throw new DuplicateUsernameException("Username '" + username + "' is already taken");
        }
        User user = users.save(new User(username, encoder.encode(body.password()), body.fullname().trim(), Role.SERVICE_PROVIDER));
        Provider provider = providers.save(new Provider(user, body.title().trim(), blank(body.description()), blank(body.location())));
        return view(provider, LocalDateTime.now(clock));
    }

    /**
     * Disabling stops the provider signing in, hides them from customers, and cancels what is booked with them, telling each customer.
     * Enabling brings them back; cancelled appointments stay cancelled.
     */
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AdminProvider setEnabled(Long id, boolean enabled, String admin) {
        Provider provider = providers.findWithUserById(id).orElseThrow(() -> new ResourceNotFoundException("Provider " + id + " not found"));
        LocalDateTime now = LocalDateTime.now(clock);
        // the same lock as creating slots, so none can appear half way through
        providers.findByUsernameForUpdate(provider.getUser().getUsername());
        provider.getUser().setEnabled(enabled);
        if (!enabled) {
            String reason = "Provider is no longer available";
            for (Long appointmentId : appointments.idsFor(provider, AppointmentService.LIVE, now, FAR)) {
                AppointmentRepository.Peek peek = appointments.peek(appointmentId).orElseThrow();
                slots.findByIdForUpdate(peek.getSlotId());
                Appointment a = appointments.findDetailedById(appointmentId).orElseThrow();
                if (AppointmentService.LIVE.contains(a.getStatus())) {
                    a.cancel(admin, reason, now);
                    notices.tell(a.getCustomer(), a, "Your appointment on " + NoticeService.when(a.getSlot().getStartTime()) + " with "
                            + provider.getUser().getFullname() + " was cancelled: " + reason);
                }
            }
        }
        return view(provider, now);
    }

    private AdminProvider view(Provider p, LocalDateTime now) {
        return new AdminProvider(p.getId(), p.getUser().getUsername(), p.getUser().getFullname(), p.getTitle(), p.getLocation(),
                p.getUser().isEnabled(), appointments.idsFor(p, AppointmentService.LIVE, now, FAR).size());
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
