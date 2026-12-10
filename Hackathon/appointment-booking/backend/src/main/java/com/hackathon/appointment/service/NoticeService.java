package com.hackathon.appointment.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.appointment.dto.NoticeList;
import com.hackathon.appointment.entity.Appointment;
import com.hackathon.appointment.entity.Notice;
import com.hackathon.appointment.entity.User;
import com.hackathon.appointment.exception.ResourceNotFoundException;
import com.hackathon.appointment.repo.NoticeRepository;
import com.hackathon.appointment.repo.UserRepository;

/** In-app notices. Nothing is e-mailed or texted. */
@Service
public class NoticeService {

    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("d MMM 'at' h:mm a", Locale.ENGLISH);

    private final NoticeRepository notices;
    private final UserRepository users;
    private final Clock clock;

    public NoticeService(NoticeRepository notices, UserRepository users, Clock clock) {
        this.notices = notices;
        this.users = users;
        this.clock = clock;
    }

    static String when(LocalDateTime time) {
        return WHEN.format(time);
    }

    /** Called inside the change it reports, so the two are saved together. */
    void tell(User user, Appointment appointment, String message) {
        String text = message.length() > 300 ? message.substring(0, 300) : message;
        notices.save(new Notice(user, text, appointment == null ? null : appointment.getId(), LocalDateTime.now(clock)));
    }

    @Transactional(readOnly = true)
    public NoticeList latest(String username) {
        User user = user(username);
        List<NoticeList.Item> items = notices.findByUserOrderByCreatedAtDescIdDesc(user, PageRequest.of(0, 20)).stream()
                .map(n -> new NoticeList.Item(n.getId(), n.getMessage(), n.getAppointmentId(), n.getCreatedAt(), n.getReadAt() != null)).toList();
        return new NoticeList(notices.countByUserAndReadAtIsNull(user), items);
    }

    @Transactional
    public void markRead(String username) {
        notices.markAllRead(user(username), LocalDateTime.now(clock));
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User " + username + " not found"));
    }
}
