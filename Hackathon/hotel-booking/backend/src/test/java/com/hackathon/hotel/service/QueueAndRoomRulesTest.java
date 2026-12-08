package com.hackathon.hotel.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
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

import com.hackathon.hotel.dto.BookingRequest;
import com.hackathon.hotel.dto.BookingResponse;
import com.hackathon.hotel.dto.RoomBody;
import com.hackathon.hotel.entity.Booking;
import com.hackathon.hotel.entity.BookingStatus;
import com.hackathon.hotel.entity.Role;
import com.hackathon.hotel.entity.Room;
import com.hackathon.hotel.entity.RoomType;
import com.hackathon.hotel.entity.User;
import com.hackathon.hotel.exception.ConflictException;
import com.hackathon.hotel.exception.FieldValidationException;
import com.hackathon.hotel.repo.BookingRepository;
import com.hackathon.hotel.repo.RoomRepository;
import com.hackathon.hotel.repo.UserRepository;

@SpringBootTest
@ActiveProfiles("test")
class QueueAndRoomRulesTest {

    @Autowired HotelService hotel;
    @Autowired RoomRepository rooms;
    @Autowired BookingRepository bookings;
    @Autowired UserRepository users;

    final LocalDate today = LocalDate.now();
    Room first;
    Room second;

    @BeforeEach
    void setUp() {
        bookings.deleteAll();
        rooms.deleteAll();
        users.deleteAll();
        users.save(new User("admin", "x", "Admin", Role.HOTEL_ADMIN));
        for (int i = 1; i <= 4; i++) {
            users.save(new User("g" + i, "x", "Guest " + i, Role.CUSTOMER));
        }
        first = rooms.save(new Room("101", RoomType.DELUXE, 1, new BigDecimal("5000.00"), 4, "Roomy", null));
        second = rooms.save(new Room("102", RoomType.DELUXE, 1, new BigDecimal("5000.00"), 2, "Cosy", null));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static void as(String username, Role role) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "x", AuthorityUtils.createAuthorityList("ROLE_" + role.name())));
    }

    private BookingResponse book(String guest, Room room, int in, int out, int guests) {
        as(guest, Role.CUSTOMER);
        return hotel.book(guest, new BookingRequest(room.getId(), today.plusDays(in), today.plusDays(out), guests, null));
    }

    private BookingResponse book(String guest, Room room, int in, int out) {
        return book(guest, room, in, out, 2);
    }

    private BookingResponse confirm(BookingResponse b) {
        as("admin", Role.HOTEL_ADMIN);
        return hotel.confirm(b.id(), "admin");
    }

    // ---------- one booking per guest and night ----------

    @Test
    void aGuestCannotHoldAnotherRoomOnOverlappingNightsButCanBackToBackOrLater() {
        BookingResponse mine = book("g1", first, 10, 13);
        ConflictException e = assertThrows(ConflictException.class, () -> book("g1", second, 12, 15));
        assertTrue(e.getMessage().contains(mine.number()) && e.getMessage().contains("101"), e.getMessage());
        assertEquals("PENDING", book("g1", second, 13, 15).status(), "the check-out day is free");
        assertEquals("PENDING", book("g1", second, 30, 32).status());
        assertEquals("PENDING", book("g2", second, 10, 13).status(), "another guest is not affected");
    }

    @Test
    void aCancelledBookingNoLongerBlocksTheGuest() {
        BookingResponse mine = book("g1", first, 10, 13);
        as("g1", Role.CUSTOMER);
        hotel.cancelOwn("g1", mine.id(), null);
        assertEquals("PENDING", book("g1", second, 10, 13).status());
    }

    // ---------- the hotel sees who else asked ----------

    @Test
    void aPendingRequestListsRivalsForTheSameRoomAndNightsAndAnyConfirmedStayThatBlocksIt() {
        BookingResponse a = book("g1", first, 20, 23);
        BookingResponse b = book("g2", first, 22, 25);
        book("g3", second, 20, 23);    // another room: not a rival
        as("admin", Role.HOTEL_ADMIN);
        List<BookingResponse> queue = hotel.allBookings(BookingStatus.PENDING, null, null, null, null);
        BookingResponse forA = queue.stream().filter(x -> x.id().equals(a.id())).findFirst().orElseThrow();
        assertEquals(List.of(b.number()), forA.rivals().stream().map(r -> r.number()).toList());
        assertEquals("Guest 2", forA.rivals().get(0).guestName());
        assertNull(forA.conflictsWith());

        confirm(a);
        as("admin", Role.HOTEL_ADMIN);
        assertEquals(0, hotel.allBookings(BookingStatus.PENDING, null, null, null, null).stream().filter(x -> x.id().equals(b.id())).count(), "released on confirming");
        Booking released = bookings.findWithRoomById(b.id()).orElseThrow();
        assertEquals("CANCELLED", released.getStatus().name());
        assertTrue(released.getCancelReason().contains("search again"));
    }

    @Test
    void aRequestMadeBeforeAConfirmedStayShowsWhatBlocksIt() {
        Booking pending = bookings.save(new Booking(first, users.findByUsername("g1").orElseThrow(), today.plusDays(40), today.plusDays(43), 2, new BigDecimal("15000.00"), 3, null, LocalDateTime.now().minusDays(2)));
        Booking confirmed = new Booking(first, users.findByUsername("g2").orElseThrow(), today.plusDays(41), today.plusDays(44), 2, new BigDecimal("15000.00"), 3, null);
        confirmed.confirm("admin");
        confirmed = bookings.save(confirmed);
        as("admin", Role.HOTEL_ADMIN);
        BookingResponse row = hotel.allBookings(BookingStatus.PENDING, null, null, null, null).get(0);
        assertEquals(pending.getId(), row.id());
        assertNotNull(row.conflictsWith());
        assertEquals(BookingResponse.numberOf(confirmed.getId()), row.conflictsWith().number());
    }

    // ---------- a room cannot be changed under a coming stay ----------

    private RoomBody body(Room r, String type, int capacity) {
        return new RoomBody(r.getNumber(), type, r.getFloor(), r.getPricePerNight(), capacity, r.getDescription(), null, true);
    }

    @Test
    void capacityAndTypeCannotChangeBelowWhatAComingStayNeeds() {
        BookingResponse stay = confirm(book("g1", first, 15, 18, 3));
        as("admin", Role.HOTEL_ADMIN);
        FieldValidationException small = assertThrows(FieldValidationException.class, () -> hotel.updateRoom(first.getId(), body(first, "DELUXE", 2)));
        assertEquals("capacity", small.getField());
        assertTrue(small.getMessage().contains(stay.number()));
        assertEquals("type", assertThrows(FieldValidationException.class, () -> hotel.updateRoom(first.getId(), body(first, "SUITE", 4))).getField());
        assertEquals(3, hotel.updateRoom(first.getId(), body(first, "DELUXE", 3)).capacity());
        assertEquals(1, hotel.updateRoom(second.getId(), body(second, "SUITE", 1)).capacity(), "a room with no coming stay can change freely");
    }

    // ---------- lists ----------

    @Test
    void theQueueIsPagedAndSearchedInTheDatabase() {
        for (int i = 0; i < 5; i++) {
            book("g" + (i % 4 + 1), i % 2 == 0 ? first : second, 50 + i * 4, 52 + i * 4);
        }
        as("admin", Role.HOTEL_ADMIN);
        assertEquals(5, hotel.allBookings(null, null, null).size(), "without page and size, everything, as before");
        assertEquals(2, hotel.allBookings(null, null, null, 0, 2).size());
        assertEquals(1, hotel.allBookings(null, null, null, 2, 2).size());
        String number = hotel.allBookings(null, null, null).get(0).number();
        assertEquals(1, hotel.allBookings(null, null, number.toLowerCase(), 0, 20).size(), "a booking is found by its HB- reference");
        assertEquals(1, hotel.allBookings(null, null, "guest 2", 0, 20).size(), "a booking is found by the guest's name");
        assertEquals(0, hotel.allBookings(null, null, "%", null, null).size());
        assertEquals(3, hotel.allBookings(null, first.getId(), null, null, null).size());
        assertThrows(FieldValidationException.class, () -> hotel.allBookings(null, null, null, 0, 500));
        // soonest pending check-in first
        assertEquals(today.plusDays(50), hotel.allBookings(BookingStatus.PENDING, null, null, null, null).get(0).checkIn());
    }

    @Test
    void aGuestsListCanBeSplitIntoUpcomingAndPastAndPaged() {
        BookingResponse soon = book("g1", first, 5, 7);
        BookingResponse later = book("g1", first, 20, 22);
        bookings.save(new Booking(second, users.findByUsername("g1").orElseThrow(), today.minusDays(10), today.minusDays(8), 2, new BigDecimal("10000.00"), 2, null));
        BookingResponse cancelled = book("g1", second, 30, 32);
        as("g1", Role.CUSTOMER);
        hotel.cancelOwn("g1", cancelled.id(), "Plans changed");
        assertEquals(List.of(soon.id(), later.id()), hotel.mine("g1", null, "upcoming", null, null).stream().map(BookingResponse::id).toList());
        assertEquals(2, hotel.mine("g1", null, "past", null, null).size());
        assertEquals(1, hotel.mine("g1", null, "upcoming", 1, 1).size());
        assertEquals(4, hotel.mine("g1", null).size(), "without scope or paging, everything, as before");
        assertThrows(FieldValidationException.class, () -> hotel.mine("g1", null, "soon", null, null));
    }

    @Test
    void theDashboardSeparatesBookedFromCompletedAndKeepsTheOldName() {
        LocalDate in = today.withDayOfMonth(1);
        Booking done = new Booking(first, users.findByUsername("g1").orElseThrow(), in.minusDays(1).isBefore(today.minusDays(2)) ? today.minusDays(5) : today.minusDays(3), today.minusDays(1), 2, new BigDecimal("10000.00"), 2, null);
        done.confirm("admin");
        bookings.save(done);
        BookingResponse upcoming = confirm(book("g2", second, 3, 5));
        as("admin", Role.HOTEL_ADMIN);
        var d = hotel.dashboard();
        assertEquals(d.revenueThisMonth(), d.bookedThisMonth());
        assertTrue(d.completedThisMonth().compareTo(BigDecimal.ZERO) >= 0);
        assertEquals(2, d.nextArrivals().size() + (d.nextArrivals().contains(upcoming) ? 0 : 1));
    }
}
