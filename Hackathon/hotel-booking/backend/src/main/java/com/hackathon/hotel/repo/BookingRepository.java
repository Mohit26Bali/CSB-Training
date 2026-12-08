package com.hackathon.hotel.repo;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.hotel.entity.Booking;
import com.hackathon.hotel.entity.BookingStatus;
import com.hackathon.hotel.entity.Room;
import com.hackathon.hotel.entity.User;

public interface BookingRepository extends JpaRepository<Booking, Long> {

    /** Plain values, so the booking is not loaded before the room row is locked. */
    interface Peek {
        Long getRoomId();

        String getCustomerUsername();
    }

    @Query("select b.room.id as roomId, b.customer.username as customerUsername from Booking b where b.id = :id")
    Optional<Peek> peek(@Param("id") Long id);

    @Query("select b from Booking b where b.room = :room and b.status in :statuses and b.checkIn < :checkOut and b.checkOut > :checkIn")
    List<Booking> findOverlapping(@Param("room") Room room, @Param("statuses") Collection<BookingStatus> statuses,
                                  @Param("checkIn") LocalDate checkIn, @Param("checkOut") LocalDate checkOut);

    @Query("select b from Booking b join fetch b.room where b.status = :status and b.checkIn < :checkOut and b.checkOut > :checkIn")
    List<Booking> findAllOverlapping(@Param("status") BookingStatus status, @Param("checkIn") LocalDate checkIn, @Param("checkOut") LocalDate checkOut);

    /** The guest's own live bookings, in any room, on overlapping nights. */
    @EntityGraph(attributePaths = { "room", "customer" })
    @Query("select b from Booking b where b.customer = :customer and b.status in :statuses and b.checkIn < :checkOut and b.checkOut > :checkIn order by b.checkIn")
    List<Booking> findOwnOverlapping(@Param("customer") User customer, @Param("statuses") Collection<BookingStatus> statuses,
                                     @Param("checkIn") LocalDate checkIn, @Param("checkOut") LocalDate checkOut);

    boolean existsByRoomAndStatusInAndCheckOutAfter(Room room, Collection<BookingStatus> statuses, LocalDate date);

    /** Live bookings of this room that end after today: what a change to the room must not break. */
    @EntityGraph(attributePaths = { "room", "customer" })
    List<Booking> findByRoomAndStatusInAndCheckOutAfter(Room room, Collection<BookingStatus> statuses, LocalDate date);

    @EntityGraph(attributePaths = { "room", "customer" })
    List<Booking> findByIdIn(Collection<Long> ids);

    @EntityGraph(attributePaths = { "room", "customer" })
    Optional<Booking> findWithRoomById(Long id);

    @EntityGraph(attributePaths = { "room", "customer" })
    List<Booking> findByCustomerOrderByCheckInDesc(User customer);

    @EntityGraph(attributePaths = { "room", "customer" })
    List<Booking> findAllByOrderByCheckInAsc();

    /** Live bookings of these rooms touching [from, to): the rivals and blockers of a page of pending requests. */
    @EntityGraph(attributePaths = { "room", "customer" })
    @Query("select b from Booking b where b.room.id in :roomIds and b.status in :statuses and b.checkIn < :to and b.checkOut > :from")
    List<Booking> findLiveInRooms(@Param("roomIds") Collection<Long> roomIds, @Param("statuses") Collection<BookingStatus> statuses,
                                  @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** Live stays touching the month, for the calendar. */
    @EntityGraph(attributePaths = { "room", "customer" })
    @Query("select b from Booking b where b.status in :statuses and b.checkIn < :to and b.checkOut > :from order by b.checkIn")
    List<Booking> findLiveBetween(@Param("statuses") Collection<BookingStatus> statuses, @Param("from") LocalDate from, @Param("to") LocalDate to);

    /**
     * The hotel's queue. term is a lower-case LIKE pattern with '!' as the escape, or null. Pending first, soonest check-in on top,
     * then everything else by check-in date, newest stays first.
     */
    @Query("select b.id from Booking b join b.room r join b.customer c where (:status is null or b.status = :status) "
            + "and (:roomId is null or r.id = :roomId) "
            + "and (:term is null or lower(c.fullname) like :term escape '!' or lower(r.number) like :term escape '!' "
            + "or concat('hb-', cast(4000 + b.id as string)) like :term escape '!') "
            + "order by case when b.status = com.hackathon.hotel.entity.BookingStatus.PENDING then 0 else 1 end, "
            + "case when b.status = com.hackathon.hotel.entity.BookingStatus.PENDING then b.checkIn end asc, b.checkIn desc, b.id desc")
    List<Long> queueIds(@Param("status") BookingStatus status, @Param("roomId") Long roomId, @Param("term") String term, Pageable page);

    /** A guest's own bookings. scope: ALL, UPCOMING (live and not yet over, soonest first) or PAST (everything else, latest first). */
    @Query("select b.id from Booking b where b.customer = :customer and (:status is null or b.status = :status) "
            + "and (:scope = 'ALL' or (:scope = 'UPCOMING' and b.status <> com.hackathon.hotel.entity.BookingStatus.CANCELLED and b.checkOut > :today) "
            + "or (:scope = 'PAST' and (b.status = com.hackathon.hotel.entity.BookingStatus.CANCELLED or b.checkOut <= :today))) "
            + "order by case when :scope = 'UPCOMING' then b.checkIn end asc, b.checkIn desc, b.id desc")
    List<Long> mineIds(@Param("customer") User customer, @Param("status") BookingStatus status, @Param("scope") String scope,
                       @Param("today") LocalDate today, Pageable page);

    @Query("select distinct b.room.id from Booking b where b.status = com.hackathon.hotel.entity.BookingStatus.CONFIRMED and b.checkIn <= :today and b.checkOut > :today")
    List<Long> occupiedRoomIds(@Param("today") LocalDate today);

    long countByStatus(BookingStatus status);

    /** Written out, because a method named ...CheckIn would be read as "check" plus the keyword In. */
    @Query("select count(b) from Booking b where b.status = :status and b.checkIn = :day")
    long countArrivals(@Param("status") BookingStatus status, @Param("day") LocalDate day);

    long countByStatusAndCheckOut(BookingStatus status, LocalDate day);

    @EntityGraph(attributePaths = { "room", "customer" })
    List<Booking> findTop5ByStatusAndCheckInGreaterThanEqualOrderByCheckInAsc(BookingStatus status, LocalDate day);

    @Query("select coalesce(sum(b.totalPrice), 0) from Booking b where b.status = :status and b.checkIn >= :from and b.checkIn < :to")
    BigDecimal sumByCheckIn(@Param("status") BookingStatus status, @Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("select coalesce(sum(b.totalPrice), 0) from Booking b where b.status = :status and b.checkOut >= :from and b.checkOut <= :to")
    BigDecimal sumByCheckOut(@Param("status") BookingStatus status, @Param("from") LocalDate from, @Param("to") LocalDate to);
}
