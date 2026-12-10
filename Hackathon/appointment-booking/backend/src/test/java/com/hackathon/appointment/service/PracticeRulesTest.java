package com.hackathon.appointment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.appointment.dto.AppointmentRequest;
import com.hackathon.appointment.dto.AppointmentResponse;
import com.hackathon.appointment.dto.PracticeBodies;
import com.hackathon.appointment.dto.SlotBody;
import com.hackathon.appointment.entity.Appointment;
import com.hackathon.appointment.entity.Provider;
import com.hackathon.appointment.entity.Role;
import com.hackathon.appointment.entity.Slot;
import com.hackathon.appointment.entity.User;
import com.hackathon.appointment.exception.BusinessRuleException;
import com.hackathon.appointment.exception.ConflictException;
import com.hackathon.appointment.exception.FieldValidationException;
import com.hackathon.appointment.exception.InvalidStatusException;
import com.hackathon.appointment.repo.AppointmentRepository;
import com.hackathon.appointment.repo.NoticeRepository;
import com.hackathon.appointment.repo.ProviderRepository;
import com.hackathon.appointment.repo.SlotRepository;
import com.hackathon.appointment.repo.UserRepository;

/** The booking rules with their real values: lead time, limits, expiry, moving, outcomes, weekly hours, blocked days, admin, old notes. */
@SpringBootTest(properties = { "app.booking.min-lead-minutes=60", "app.booking.max-upcoming=5", "app.booking.max-per-provider=2" })
@ActiveProfiles("test")
class PracticeRulesTest {

    @Autowired AppointmentService service;
    @Autowired ScheduleService schedule;
    @Autowired AdminService admin;
    @Autowired NoticeService notices;
    @Autowired MaintenanceService maintenance;
    @Autowired BookingRules rules;
    @Autowired ProviderRepository providers;
    @Autowired SlotRepository slots;
    @Autowired AppointmentRepository appointments;
    @Autowired UserRepository users;
    @Autowired NoticeRepository noticeRepo;

    Provider dentist;
    Provider physio;
    final LocalDate day = LocalDate.now().plusDays(3);

    @BeforeEach
    void setUp() {
        noticeRepo.deleteAll();
        appointments.deleteAll();
        slots.deleteAll();
        providers.deleteAll();
        users.deleteAll();
        dentist = providers.save(new Provider(users.save(new User("prov1", "x", "Dr. Dent", Role.SERVICE_PROVIDER)), "Dentist", null, null));
        physio = providers.save(new Provider(users.save(new User("prov2", "x", "Pia Physio", Role.SERVICE_PROVIDER)), "Physio", null, null));
        users.save(new User("c1", "x", "Customer One", Role.CUSTOMER));
        users.save(new User("c2", "x", "Customer Two", Role.CUSTOMER));
        users.save(new User("boss", "x", "Practice Admin", Role.ADMIN));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static void as(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                username, null, AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    private static void customer() {
        as("c1", Role.CUSTOMER);
    }

    private static void provider() {
        as("prov1", Role.SERVICE_PROVIDER);
    }

    private Slot slot(Provider p, LocalDateTime start) {
        return slots.save(new Slot(p, start, start.plusMinutes(30)));
    }

    private Slot at(Provider p, int hour) {
        return slot(p, day.atTime(hour, 0));
    }

    private AppointmentResponse book(Slot s) {
        customer();
        return service.book("c1", new AppointmentRequest(s.getId(), "Tooth ache"));
    }

    private AppointmentResponse confirm(Long id) {
        provider();
        return service.confirm("prov1", id);
    }

    private static String field(Runnable run) {
        return assertThrows(FieldValidationException.class, run::run).getField();
    }

    private long unread(String who) {
        return notices.latest(who).unread();
    }

    @Test
    void aTimeLessThanAnHourAwayCannotBeBooked() {
        Slot soon = slot(dentist, LocalDateTime.now().plusMinutes(30));
        assertEquals("slotId", field(() -> book(soon)));
        assertEquals("PENDING", book(slot(dentist, LocalDateTime.now().plusMinutes(75))).status());
    }

    @Test
    void aCustomerHoldsTwoWithOneProviderAndFiveInAll() {
        book(at(dentist, 9));
        book(at(dentist, 10));
        assertTrue(assertThrows(ConflictException.class, () -> book(at(dentist, 11))).getMessage().contains("2 upcoming appointments with"));
        book(at(physio, 11));
        book(at(physio, 12));
        Provider third = providers.save(new Provider(users.save(new User("prov3", "x", "Third", Role.SERVICE_PROVIDER)), "Other", null, null));
        book(at(third, 13));
        assertTrue(assertThrows(ConflictException.class, () -> book(at(third, 14))).getMessage().contains("5 upcoming"));
    }

    @Test
    void requestsExpireAfterADayOrTwoHoursBeforeTheStart() {
        LocalDateTime now = LocalDateTime.of(2027, 1, 1, 9, 0);
        assertEquals(now.plusHours(24), rules.expiresAt(now, now.plusDays(5)));
        assertEquals(now.plusHours(3), rules.expiresAt(now, now.plusHours(5)));
        assertEquals(now.plusMinutes(90), rules.expiresAt(now, now.plusMinutes(90)));

        Slot s = at(dentist, 9);
        AppointmentResponse a = book(s);
        assertEquals(0, maintenance.expireRequests());
        Appointment stored = appointments.findById(a.id()).orElseThrow();
        stored.setExpiresAt(LocalDateTime.now().minusMinutes(1));
        appointments.save(stored);
        assertThrows(BusinessRuleException.class, () -> confirm(a.id()));
        assertEquals(1, maintenance.expireRequests());
        assertEquals("EXPIRED", appointments.findById(a.id()).orElseThrow().getStatus().name());
        assertTrue(notices.latest("c1").items().get(0).message().contains("expired"));
        as("c2", Role.CUSTOMER);
        assertEquals("PENDING", service.book("c2", new AppointmentRequest(s.getId(), null)).status(), "the slot is on offer again");
    }

    @Test
    void movingNeedsAgreementFromTheOtherSide() {
        AppointmentResponse a = book(at(dentist, 9));
        confirm(a.id());
        Slot later = at(dentist, 15);
        customer();
        AppointmentResponse moved = service.rescheduleOwn("c1", a.id(), later.getId());
        assertEquals("PENDING", moved.status());
        assertEquals(later.getId(), moved.slotId());
        assertEquals(1, unread("prov1") - 1);
        confirm(a.id());

        Slot proposed = at(dentist, 16);
        provider();
        AppointmentResponse offer = service.rescheduleAsProvider("prov1", a.id(), proposed.getId());
        assertTrue(offer.awaitingCustomer());
        assertThrows(InvalidStatusException.class, () -> service.confirm("prov1", a.id()));
        customer();
        assertEquals("CONFIRMED", service.accept("c1", a.id()).status());

        customer();
        assertEquals("slotId", field(() -> service.rescheduleOwn("c1", a.id(), proposed.getId())));
        assertEquals("slotId", field(() -> service.rescheduleOwn("c1", a.id(), at(physio, 9).getId())));
        as("c2", Role.CUSTOMER);
        Slot taken = at(dentist, 17);
        service.book("c2", new AppointmentRequest(taken.getId(), null));
        customer();
        assertThrows(ConflictException.class, () -> service.rescheduleOwn("c1", a.id(), taken.getId()));
    }

    @Test
    void anAppointmentCannotBeMovedInsideTheProvidersNoticeAndTheProviderSetsIt() {
        AppointmentResponse a = book(slot(dentist, LocalDateTime.now().plusHours(5)));
        provider();
        service.updateProfile("prov1", new com.hackathon.appointment.dto.ProfileBody("Dentist", null, null, 8));
        Slot later = at(dentist, 15);
        customer();
        assertThrows(BusinessRuleException.class, () -> service.rescheduleOwn("c1", a.id(), later.getId()));
        assertTrue(service.cancelOwn("c1", a.id(), null).lateCancel());
    }

    @Test
    void theProviderRecordsWhetherTheCustomerCame() {
        AppointmentResponse a = book(at(dentist, 9));
        confirm(a.id());
        assertThrows(BusinessRuleException.class, () -> service.recordOutcome("prov1", a.id(), "COMPLETED"));
        Slot past = slot(dentist, LocalDateTime.now().minusHours(3));
        Appointment done = new Appointment(past, users.findByUsername("c1").orElseThrow(), "x");
        done.confirm("prov1", LocalDateTime.now().minusHours(5));
        Long id = appointments.save(done).getId();
        provider();
        assertEquals("outcome", field(() -> service.recordOutcome("prov1", id, "LOST")));
        assertEquals("NO_SHOW", service.recordOutcome("prov1", id, "no_show").status());
        assertEquals("COMPLETED", service.recordOutcome("prov1", id, "COMPLETED").status());
        assertEquals("COMPLETED", service.mySlots("prov1", past.getStartTime().toLocalDate(), 1).stream()
                .filter(s -> s.id().equals(past.getId())).findFirst().orElseThrow().status(), "the slot still reads as used");
    }

    @Test
    void weeklyHoursMakeSlotsAndABlockedDayCancelsAndPreventsThem() {
        provider();
        assertThrows(ConflictException.class, () -> schedule.generate("prov1", 1));
        var monday = new PracticeBodies.Hour(1, LocalTime.of(9, 0), LocalTime.of(11, 0), 30);
        assertEquals("hours", field(() -> schedule.saveHours("prov1",
                List.of(monday, new PracticeBodies.Hour(1, LocalTime.of(10, 0), LocalTime.of(12, 0), 30)))));
        schedule.saveHours("prov1", List.of(monday));
        var made = schedule.generate("prov1", 3);
        assertTrue(made.created() >= 8, "at least two whole Mondays: " + made.created());
        assertEquals(0, schedule.generate("prov1", 3).created(), "doing it twice adds nothing");

        Slot booked = slots.findAll().stream().filter(s -> s.getStartTime().isAfter(LocalDateTime.now().plusDays(1))).findFirst().orElseThrow();
        AppointmentResponse a = book(booked);
        LocalDate away = booked.getStartTime().toLocalDate();
        provider();
        var blocked = schedule.block("prov1", new PracticeBodies.Block(away, "At a conference"));
        assertEquals(1, blocked.cancelled());
        assertEquals("CANCELLED", appointments.findById(a.id()).orElseThrow().getStatus().name());
        assertTrue(notices.latest("c1").items().get(0).message().contains("At a conference"));
        assertThrows(ConflictException.class, () -> service.createSlot("prov1", new SlotBody(away, LocalTime.of(13, 0), 30)));
        schedule.unblock("prov1", blocked.id());
        assertEquals("AVAILABLE", service.createSlot("prov1", new SlotBody(away, LocalTime.of(13, 0), 30)).status());
    }

    @Test
    void theAdministratorAddsAndDisablesProvidersAndNeverSeesNotes() {
        as("boss", Role.ADMIN);
        var made = admin.create(new PracticeBodies.NewProvider("New.Doc", "Dr. New", "longpassword1", "GP", null, null));
        assertEquals("new.doc", made.username());
        assertThrows(RuntimeException.class, () -> admin.create(new PracticeBodies.NewProvider("new.doc", "x", "longpassword1", "GP", null, null)));

        Slot s = at(dentist, 9);
        AppointmentResponse a = book(s);
        as("boss", Role.ADMIN);
        var seen = service.slotsForAdmin(dentist.getId(), day, 1).get(0);
        assertNull(seen.reason());
        assertNull(seen.customerName());

        assertEquals(false, admin.setEnabled(dentist.getId(), false, "boss").enabled());
        assertEquals("CANCELLED", appointments.findById(a.id()).orElseThrow().getStatus().name());
        assertTrue(service.providers(null).stream().noneMatch(p -> p.id().equals(dentist.getId())));
        assertEquals(1, unread("c1"));
        notices.markRead("c1");
        assertEquals(0, unread("c1"));
        customer();
        assertThrows(AccessDeniedException.class, () -> admin.providers());
        assertThrows(BusinessRuleException.class, () -> book(at(dentist, 10)));
        provider();
        assertThrows(AccessDeniedException.class, () -> service.slotsForAdmin(physio.getId(), day, 1));
    }

    @Test
    void bookingNotesAreErasedNinetyDaysAfterTheAppointment() {
        User c1 = users.findByUsername("c1").orElseThrow();
        Long old = appointments.save(new Appointment(slot(dentist, LocalDateTime.now().minusDays(92)), c1, "Private matter")).getId();
        Long recent = appointments.save(new Appointment(slot(dentist, LocalDateTime.now().minusDays(80)), c1, "Still needed")).getId();
        maintenance.eraseOldNotes();
        assertNull(appointments.findById(old).orElseThrow().getReason());
        assertEquals("Still needed", appointments.findById(recent).orElseThrow().getReason());
    }
}
