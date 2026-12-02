package com.hackathon.vehicle.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import com.hackathon.vehicle.dto.BookingRequest;
import com.hackathon.vehicle.dto.BookingResponse;
import com.hackathon.vehicle.dto.ServiceTypeBody;
import com.hackathon.vehicle.dto.VehicleBody;
import com.hackathon.vehicle.entity.Center;
import com.hackathon.vehicle.entity.Role;
import com.hackathon.vehicle.entity.ServiceBooking;
import com.hackathon.vehicle.entity.ServiceType;
import com.hackathon.vehicle.entity.User;
import com.hackathon.vehicle.entity.Vehicle;
import com.hackathon.vehicle.entity.VehicleType;
import com.hackathon.vehicle.exception.ConflictException;
import com.hackathon.vehicle.exception.FieldValidationException;
import com.hackathon.vehicle.repo.CenterRepository;
import com.hackathon.vehicle.repo.ServiceBookingRepository;
import com.hackathon.vehicle.repo.ServiceTypeRepository;
import com.hackathon.vehicle.repo.UserRepository;
import com.hackathon.vehicle.repo.VehicleRepository;

@SpringBootTest
@ActiveProfiles("test")
class WorkshopCorrectnessTest {

    @Autowired GarageService garage;
    @Autowired VehicleRepository vehicles;
    @Autowired ServiceTypeRepository services;
    @Autowired ServiceBookingRepository bookings;
    @Autowired CenterRepository centers;
    @Autowired UserRepository users;

    final LocalDate today = LocalDate.now();
    ServiceType basic;
    User customer;
    Vehicle first;
    Vehicle second;
    Vehicle third;

    @BeforeEach
    void setUp() {
        bookings.deleteAll();
        vehicles.deleteAll();
        services.deleteAll();
        centers.deleteAll();
        users.deleteAll();
        users.save(new User("admin", "x", "Admin", Role.SERVICE_ADMIN));
        customer = users.save(new User("c1", "x", "Customer One", Role.CUSTOMER));
        centers.save(new Center(3));
        basic = services.save(new ServiceType("Basic service", "Oil and checks", 1, new BigDecimal("2000.00"), true));
        first = vehicles.save(new Vehicle(customer, "MH12AB1111", VehicleType.CAR, "Maruti Suzuki", "Swift", 2019));
        second = vehicles.save(new Vehicle(customer, "MH12AB2222", VehicleType.CAR, "Honda", "City", 2018));
        third = vehicles.save(new Vehicle(customer, "MH12AB3333", VehicleType.CAR, "Tata", "Nexon", 2022));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static void as(String username) {
        String role = username.equals("admin") ? "ROLE_SERVICE_ADMIN" : "ROLE_CUSTOMER";
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "x", AuthorityUtils.createAuthorityList(role)));
    }

    private BookingResponse book(Vehicle v, LocalDate day) {
        as("c1");
        return garage.book("c1", new BookingRequest(v.getId(), basic.getId(), day, null));
    }

    /** A job started days ago that should have finished; the API cannot create one, so it is stored directly. */
    private ServiceBooking lateJob(Vehicle v) {
        ServiceBooking b = new ServiceBooking(v, customer, basic, today.minusDays(4), new BigDecimal("2000.00"), null);
        b.start("admin");
        return bookings.save(b);
    }

    @Test
    void baysCannotDropBelowABookingMoreThanSixtyDaysAhead() {
        LocalDate far = today.plusDays(75);
        book(first, far);
        book(second, far);
        book(third, far);
        as("admin");
        FieldValidationException e = assertThrows(FieldValidationException.class, () -> garage.setBays(2));
        assertTrue(e.getMessage().contains(far.toString()), e.getMessage());
        assertEquals(4, garage.setBays(4));
        assertEquals(3, garage.setBays(3));
    }

    @Test
    void editingAServiceLeavesBookingsAsTheyWereAgreed() {
        BookingResponse made = book(first, today.plusDays(5));
        // a row from before names were stored
        ServiceBooking old = bookings.save(new ServiceBooking(second, customer, basic, today.plusDays(6), new BigDecimal("2000.00"), null));
        org.springframework.test.util.ReflectionTestUtils.setField(old, "serviceName", null);
        bookings.save(old);
        as("admin");
        garage.updateService(basic.getId(), new ServiceTypeBody("Quick service", "Changed", 4, new BigDecimal("9000.00"), true));
        as("c1");
        for (BookingResponse b : garage.mine("c1", "upcoming")) {
            assertEquals("Basic service", b.serviceName());
            assertEquals(1, b.days());
            assertEquals(b.startDate(), b.endDate());
        }
        assertEquals(made.estimatedCost(), garage.mine("c1", "upcoming").get(0).estimatedCost());
        assertEquals("Quick service", book(third, today.plusDays(10)).serviceName());
    }

    @Test
    void aLateJobKeepsItsBayTodayUntilItIsCompleted() {
        ServiceBooking late = lateJob(first);
        as("admin");
        assertEquals(1, garage.availability(today, 2).get(0).booked());
        assertEquals(0, garage.availability(today, 2).get(1).booked(), "when it will finish is not known, so later days are not blocked");
        assertEquals(1, garage.dashboard().lateJobs());
        assertThrows(FieldValidationException.class, () -> garage.setBays(0));
        assertThrows(ConflictException.class, () -> book(first, today), "the vehicle is still in the workshop");

        as("c1");
        BookingResponse shown = garage.mine("c1", "upcoming").get(0);
        assertTrue(shown.late(), "still in service, so it is not history");

        as("admin");
        garage.setBays(1);
        assertThrows(ConflictException.class, () -> book(second, today), "the only bay is still occupied");
        as("admin");
        garage.complete("admin", late.getId(), new com.hackathon.vehicle.dto.CompleteBody(null, null));
        assertEquals(0, garage.availability(today, 1).get(0).booked());
        book(second, today);
    }

    @Test
    void bharatSeriesPlatesAreAcceptedByTheirFormatAndFarFutureModelYearsAreNot() {
        jakarta.validation.Validator validator = jakarta.validation.Validation.buildDefaultValidatorFactory().getValidator();
        for (String ok : new String[] { "22BH1234AA", "22 bh 1234 a", "MH12AB1234" }) {
            assertTrue(validator.validate(new VehicleBody(ok, VehicleType.CAR, "A", "B", 2020)).isEmpty(), ok);
        }
        assertEquals(1, validator.validate(new VehicleBody("22XX1234AA", VehicleType.CAR, "A", "B", 2020)).size());
        as("c1");
        assertEquals("22BH1234AA", garage.registerVehicle("c1", new VehicleBody("22 BH 1234 AA", VehicleType.CAR, "A", "B", today.getYear() + 1)).number());
        assertEquals("year", assertThrows(FieldValidationException.class,
                () -> garage.registerVehicle("c1", new VehicleBody("MH12AB9999", VehicleType.CAR, "A", "B", today.getYear() + 2))).getField());
    }

    @Test
    void theScheduleHasViewsAndPagesAndSearchesInTheDatabase() {
        lateJob(first);
        book(second, today);
        BookingResponse later = book(third, today.plusDays(8));
        BookingResponse cancelled = book(second, today.plusDays(9));
        as("c1");
        garage.cancelOwn("c1", cancelled.id(), "Away");
        as("admin");
        assertEquals(List.of("IN_SERVICE", "BOOKED"), garage.allBookings(null, null, null, "today", null, null).stream().map(BookingResponse::status).toList());
        assertEquals(List.of(later.id()), garage.allBookings(null, null, null, "upcoming", null, null).stream().map(BookingResponse::id).toList());
        assertEquals(List.of(cancelled.id()), garage.allBookings(null, null, null, "history", null, null).stream().map(BookingResponse::id).toList());
        assertEquals(4, garage.allBookings(null, null, null).size(), "without view, page and size, everything, as before");
        assertEquals(2, garage.allBookings(null, null, null, null, 0, 2).size());
        assertEquals(1, garage.allBookings(null, null, later.number(), null, null, null).size());
        assertEquals(1, garage.allBookings(null, null, "NEXON", null, null, null).size());
        assertEquals(0, garage.allBookings(null, null, "%", null, null, null).size());
        assertEquals(4, garage.allBookings(null, null, "basic", null, null, null).size());
        assertThrows(FieldValidationException.class, () -> garage.allBookings(null, null, null, "soon", null, null));

        assertEquals(1, garage.searchVehicles("marutisuzuki", null, null).size());
        assertEquals(1, garage.searchVehicles("mh 12-ab 2222", null, null).size());
        assertEquals(2, garage.searchVehicles(null, 0, 2).size());

        as("c1");
        assertEquals(1, garage.mine("c1", "upcoming", 0, 1).size());
        assertThrows(FieldValidationException.class, () -> garage.mine("c1", "all", 0, 1));
    }

    @Test
    void theDashboardCountsMissedArrivals() {
        bookings.save(new ServiceBooking(first, customer, basic, today.minusDays(3), new BigDecimal("2000.00"), null));
        as("admin");
        assertEquals(1, garage.dashboard().missedArrivals());
        assertTrue(garage.allBookings(null, null, null, "today", null, null).get(0).missed());
    }
}
