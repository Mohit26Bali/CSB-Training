package com.hackathon.appointment.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.appointment.dto.AppointmentRequest;
import com.hackathon.appointment.dto.AppointmentResponse;
import com.hackathon.appointment.dto.ProviderDashboard;
import com.hackathon.appointment.entity.AppointmentStatus;
import com.hackathon.appointment.entity.Provider;
import com.hackathon.appointment.entity.Role;
import com.hackathon.appointment.entity.Slot;
import com.hackathon.appointment.entity.User;
import com.hackathon.appointment.exception.ConflictException;
import com.hackathon.appointment.exception.FieldValidationException;
import com.hackathon.appointment.repo.AppointmentRepository;
import com.hackathon.appointment.repo.ProviderRepository;
import com.hackathon.appointment.repo.SlotRepository;
import com.hackathon.appointment.repo.UserRepository;

/** Phase 1: a retry is not an error, lists are filtered and paged in SQL, the dashboard is bounded, and "now" is the practice's clock. */
@SpringBootTest
@ActiveProfiles("test")
class PagingAndRetryTest {

    @Autowired AppointmentService service;
    @Autowired ProviderRepository providers;
    @Autowired SlotRepository slots;
    @Autowired AppointmentRepository appointments;
    @Autowired UserRepository users;
    @Autowired Clock clock;

    Provider dentist;
    LocalDate tomorrow;

    @BeforeEach
    void setUp() {
        appointments.deleteAll();
        slots.deleteAll();
        providers.deleteAll();
        users.deleteAll();
        tomorrow = LocalDate.now(clock).plusDays(1);
        User p1 = users.save(new User("prov1", "x", "Dr. Dent", Role.SERVICE_PROVIDER));
        for (int i = 1; i <= 5; i++) {
            users.save(new User("c" + i, "x", "Customer " + i, Role.CUSTOMER));
        }
        dentist = providers.save(new Provider(p1, "Dentist", "Teeth", "Pune"));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    static void loginAs(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "x",
                AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    Slot slotOn(int daysAhead, int hour, int minute) {
        LocalDateTime start = LocalDate.now(clock).plusDays(daysAhead).atTime(hour, minute);
        return slots.save(new Slot(dentist, start, start.plusMinutes(30)));
    }

    AppointmentRequest request(Slot slot, String note) {
        return new AppointmentRequest(slot.getId(), note);
    }

    AppointmentService.Booking bookOrFind(String customer, Slot slot) {
        loginAs(customer, Role.CUSTOMER);
        return service.bookOrFind(customer, request(slot, "Check-up"));
    }

    List<Long> ids(List<AppointmentResponse> list) {
        return list.stream().map(AppointmentResponse::id).toList();
    }

    // ---------- a retry is not an error ----------

    @Test
    void bookingTheSameSlotTwiceReturnsYourOwnAppointmentInsteadOfSayingItWasTaken() {
        Slot slot = slotOn(1, 9, 0);
        AppointmentService.Booking first = bookOrFind("c1", slot);
        AppointmentService.Booking retry = bookOrFind("c1", slot);
        assertTrue(first.created());
        assertFalse(retry.created());
        assertEquals(first.appointment().id(), retry.appointment().id());
        assertEquals(1, appointments.count());
    }

    @Test
    void anotherCustomerStillGetsTheSlotHasJustBeenTakenAnswer() {
        Slot slot = slotOn(1, 9, 0);
        bookOrFind("c1", slot);
        assertThrows(ConflictException.class, () -> bookOrFind("c2", slot));
        assertEquals(1, appointments.count());
    }

    @Test
    void afterCancellingYouCanBookTheSameSlotAgainAsANewAppointment() {
        Slot slot = slotOn(3, 9, 0);
        AppointmentService.Booking first = bookOrFind("c1", slot);
        loginAs("c1", Role.CUSTOMER);
        service.cancelOwn("c1", first.appointment().id(), "Changed my mind");
        AppointmentService.Booking again = bookOrFind("c1", slot);
        assertTrue(again.created());
        assertFalse(again.appointment().id().equals(first.appointment().id()));
    }

    @Test
    void fiveParallelDoubleClicksMakeOneAppointmentAndEveryoneGetsIt() throws Exception {
        Slot slot = slotOn(1, 9, 0);
        ExecutorService pool = Executors.newFixedThreadPool(5);
        try {
            List<Callable<AppointmentService.Booking>> tasks = IntStream.range(0, 5).<Callable<AppointmentService.Booking>>mapToObj(i -> () -> {
                loginAs("c1", Role.CUSTOMER);
                try {
                    return service.bookOrFind("c1", request(slot, "Check-up"));
                } finally {
                    SecurityContextHolder.clearContext();
                }
            }).toList();
            List<AppointmentService.Booking> results = new ArrayList<>();
            for (var f : pool.invokeAll(tasks)) {
                results.add(f.get());
            }
            assertEquals(1, appointments.count());
            assertEquals(1, results.stream().filter(AppointmentService.Booking::created).count());
            assertEquals(1, results.stream().map(r -> r.appointment().id()).distinct().count());
        } finally {
            pool.shutdownNow();
        }
    }

    // ---------- the customer's lists, in SQL and a page at a time ----------

    @Test
    void myAppointmentsArePagedNewestOrderKept() {
        List<Long> booked = new ArrayList<>();
        for (int day = 1; day <= 5; day++) {
            booked.add(bookOrFind("c1", slotOn(day, 9, 0)).appointment().id());
        }
        loginAs("c1", Role.CUSTOMER);
        assertEquals(booked.subList(0, 2), ids(service.mine("c1", "upcoming", 0, 2)));      // soonest first
        assertEquals(booked.subList(2, 4), ids(service.mine("c1", "upcoming", 1, 2)));
        assertEquals(booked.subList(4, 5), ids(service.mine("c1", "upcoming", 2, 2)));
        assertTrue(service.mine("c1", "upcoming", 3, 2).isEmpty());
        assertEquals(booked, ids(service.mine("c1", "upcoming")), "the two-argument form still returns everything");
        assertEquals(booked, ids(service.mine("c1", null)), "and so does the default scope");
    }

    @Test
    void cancelledAndPastAppointmentsAreInPreviousAndTheyPageToo() {
        AppointmentService.Booking keep = bookOrFind("c1", slotOn(2, 9, 0));
        AppointmentService.Booking drop = bookOrFind("c1", slotOn(3, 9, 0));
        loginAs("c1", Role.CUSTOMER);
        service.cancelOwn("c1", drop.appointment().id(), "Changed my mind");
        assertEquals(List.of(keep.appointment().id()), ids(service.mine("c1", "upcoming", 0, 10)));
        assertEquals(List.of(drop.appointment().id()), ids(service.mine("c1", "previous", 0, 10)));
        assertEquals(List.of(keep.appointment().id(), drop.appointment().id()), ids(service.mine("c1", "all")));
    }

    @Test
    void pagingIsValidated() {
        loginAs("c1", Role.CUSTOMER);
        assertEquals("size", assertThrows(FieldValidationException.class, () -> service.mine("c1", "upcoming", 0, 0)).getField());
        assertEquals("size", assertThrows(FieldValidationException.class, () -> service.mine("c1", "upcoming", 0, 101)).getField());
        assertEquals("page", assertThrows(FieldValidationException.class, () -> service.mine("c1", "upcoming", -1, 10)).getField());
        assertEquals("scope", assertThrows(FieldValidationException.class, () -> service.mine("c1", "all", 0, 10)).getField());
        loginAs("prov1", Role.SERVICE_PROVIDER);
        assertEquals("size", assertThrows(FieldValidationException.class, () -> service.appointments("prov1", null, null, null, 0, 500)).getField());
    }

    // ---------- the provider's list, in SQL ----------

    @Test
    void theProvidersListFiltersByStatusDateAndSearchPendingFirst() {
        AppointmentService.Booking a = bookOrFind("c1", slotOn(1, 9, 0));
        AppointmentService.Booking b = bookOrFind("c2", slotOn(1, 10, 0));
        AppointmentService.Booking c = bookOrFind("c3", slotOn(2, 9, 0));
        loginAs("prov1", Role.SERVICE_PROVIDER);
        service.confirm("prov1", a.appointment().id());                                  // a is now CONFIRMED; b and c stay PENDING

        assertEquals(List.of(b.appointment().id(), c.appointment().id(), a.appointment().id()), ids(service.appointments("prov1", null, null, null)),
                "pending first (by time), then the rest");
        assertEquals(List.of(b.appointment().id(), c.appointment().id()), ids(service.appointments("prov1", AppointmentStatus.PENDING, null, null)));
        assertEquals(List.of(b.appointment().id(), a.appointment().id()).stream().sorted().toList(),
                ids(service.appointments("prov1", null, tomorrow, null)).stream().sorted().toList());
        assertEquals(List.of(c.appointment().id()), ids(service.appointments("prov1", null, null, "customer 3")));
        assertEquals(List.of(a.appointment().id()), ids(service.appointments("prov1", null, null, a.appointment().number().toLowerCase())));
        assertEquals(3, service.appointments("prov1", null, null, "check-up").size(), "the note is searched too");
        assertTrue(service.appointments("prov1", null, null, "50%_off").isEmpty(), "LIKE wildcards in a search are harmless");
    }

    @Test
    void theProvidersListPagesInSql() {
        List<Long> made = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            made.add(bookOrFind("c" + (i + 1), slotOn(1, 9 + i, 0)).appointment().id());
        }
        loginAs("prov1", Role.SERVICE_PROVIDER);
        assertEquals(made.subList(0, 2), ids(service.appointments("prov1", null, null, null, 0, 2)));
        assertEquals(made.subList(2, 4), ids(service.appointments("prov1", null, null, null, 1, 2)));
        assertEquals(made.subList(4, 5), ids(service.appointments("prov1", null, null, null, 2, 2)));
        assertEquals(5, service.appointments("prov1", null, null, null, 0, null).size(), "a page without a size uses the default size");
    }

    // ---------- the dashboard is bounded ----------

    @Test
    void theDashboardShowsAtMostTheNextFiveAndCountsInSql() {
        for (int i = 0; i < 7; i++) {
            bookOrFind("c" + (i % 5 + 1), slotOn(1 + i / 3, 9 + i % 3, 0));                // seven appointments over three days (one customer repeats)
        }
        loginAs("prov1", Role.SERVICE_PROVIDER);
        ProviderDashboard d = service.dashboard("prov1");
        assertEquals(7, d.pending());
        assertEquals(0, d.upcomingConfirmed());
        assertEquals(5, d.next().size());
        List<LocalDateTime> starts = d.next().stream().map(AppointmentResponse::start).toList();
        assertEquals(starts.stream().sorted().toList(), starts, "the next ones are in time order");
    }

    // ---------- the practice's clock ----------

    @Test
    void timesAreStampedOnThePracticesClock() {
        AppointmentService.Booking booked = bookOrFind("c1", slotOn(1, 9, 0));
        assertTrue(Duration.between(booked.appointment().createdAt(), LocalDateTime.now(clock)).abs().toSeconds() < 30);
        assertEquals(ZoneId.of(System.getProperty("user.timezone")), clock.getZone(), "the test profile follows the machine's zone");
    }
}
