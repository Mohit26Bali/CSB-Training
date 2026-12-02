package com.hackathon.vehicle.repo;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.vehicle.dto.ServiceCount;
import com.hackathon.vehicle.entity.ServiceType;
import com.hackathon.vehicle.entity.BookingStatus;
import com.hackathon.vehicle.entity.ServiceBooking;
import com.hackathon.vehicle.entity.User;
import com.hackathon.vehicle.entity.Vehicle;

public interface ServiceBookingRepository extends JpaRepository<ServiceBooking, Long> {

    /** Plain values, so the booking is not loaded before the center row is locked. */
    interface Peek {
        String getCustomerUsername();
    }

    @Query("select b.customer.username as customerUsername from ServiceBooking b where b.id = :id")
    Optional<Peek> peek(@Param("id") Long id);

    @EntityGraph(attributePaths = { "vehicle", "customer", "serviceType" })
    @Query("select b from ServiceBooking b where b.status in :statuses and b.startDate <= :end and b.endDate >= :start")
    List<ServiceBooking> findLiveBetween(@Param("statuses") Collection<BookingStatus> statuses, @Param("start") LocalDate start, @Param("end") LocalDate end);

    @EntityGraph(attributePaths = { "vehicle", "customer", "serviceType" })
    Optional<ServiceBooking> findDetailedById(Long id);

    @EntityGraph(attributePaths = { "vehicle", "customer", "serviceType" })
    List<ServiceBooking> findByCustomerOrderByStartDateDesc(User customer);

    @EntityGraph(attributePaths = { "vehicle", "customer", "serviceType" })
    List<ServiceBooking> findByVehicleOrderByStartDateDesc(Vehicle vehicle);

    @EntityGraph(attributePaths = { "vehicle", "customer", "serviceType" })
    List<ServiceBooking> findByStatusAndEndDateBefore(BookingStatus status, LocalDate day);

    @EntityGraph(attributePaths = { "vehicle", "customer", "serviceType" })
    List<ServiceBooking> findByStatusInAndEndDateGreaterThanEqual(Collection<BookingStatus> statuses, LocalDate day);

    @EntityGraph(attributePaths = { "vehicle", "customer", "serviceType" })
    List<ServiceBooking> findByIdIn(Collection<Long> ids);

    List<ServiceBooking> findByVehicleIn(Collection<Vehicle> vehicles);

    long countByStatus(BookingStatus status);

    long countByStatusAndStartDate(BookingStatus status, LocalDate day);

    long countByStatusAndStartDateBefore(BookingStatus status, LocalDate day);

    long countByStatusAndStartDateGreaterThanEqual(BookingStatus status, LocalDate day);

    long countByStatusAndEndDateBefore(BookingStatus status, LocalDate day);

    List<ServiceBooking> findByStatusAndCompletedAtBetween(BookingStatus status, LocalDateTime from, LocalDateTime to);

    @Query("select new com.hackathon.vehicle.dto.ServiceCount(s.name, count(b)) from ServiceBooking b join b.serviceType s "
            + "where b.status <> com.hackathon.vehicle.entity.BookingStatus.CANCELLED group by s.id, s.name order by count(b) desc, s.name")
    List<ServiceCount> mostBooked(Pageable top);

    /** Before a service is renamed, bookings made without a stored name keep the old one. */
    @Modifying
    @Query("update ServiceBooking b set b.serviceName = :name where b.serviceType = :type and b.serviceName is null")
    int keepName(@Param("type") ServiceType type, @Param("name") String name);

    /** Filters of the garage's schedule. term is a lower-case LIKE pattern with '!' as the escape. view: ALL, TODAY, UPCOMING or HISTORY. */
    String SCHEDULE = "select b.id from ServiceBooking b join b.vehicle v join b.customer c join b.serviceType s "
            + "where (:status is null or b.status = :status) "
            + "and (:day is null or (b.startDate <= :day and b.endDate >= :day)) "
            + "and (:term is null or lower(v.number) like :term escape '!' or lower(v.make) like :term escape '!' "
            + "or lower(v.model) like :term escape '!' or lower(c.fullname) like :term escape '!' or lower(c.username) like :term escape '!' "
            + "or lower(coalesce(b.serviceName, s.name)) like :term escape '!' or concat('vs-', cast(5000 + b.id as string)) like :term escape '!') "
            + "and (:view = 'ALL' "
            + "or (:view = 'TODAY' and (b.status = com.hackathon.vehicle.entity.BookingStatus.IN_SERVICE "
            + "or (b.status = com.hackathon.vehicle.entity.BookingStatus.BOOKED and b.startDate <= :today))) "
            + "or (:view = 'UPCOMING' and b.status = com.hackathon.vehicle.entity.BookingStatus.BOOKED and b.startDate > :today) "
            + "or (:view = 'HISTORY' and (b.status = com.hackathon.vehicle.entity.BookingStatus.COMPLETED "
            + "or b.status = com.hackathon.vehicle.entity.BookingStatus.CANCELLED))) ";

    /** In service first, then booked, completed and cancelled; soonest first within each. */
    @Query(SCHEDULE + "order by case b.status when com.hackathon.vehicle.entity.BookingStatus.IN_SERVICE then 0 "
            + "when com.hackathon.vehicle.entity.BookingStatus.BOOKED then 1 "
            + "when com.hackathon.vehicle.entity.BookingStatus.COMPLETED then 2 else 3 end, b.startDate, b.id")
    List<Long> scheduleIds(@Param("status") BookingStatus status, @Param("day") LocalDate day, @Param("term") String term,
                           @Param("view") String view, @Param("today") LocalDate today, Pageable page);

    /** Latest first, for history. */
    @Query(SCHEDULE + "order by b.startDate desc, b.id desc")
    List<Long> scheduleIdsLatestFirst(@Param("status") BookingStatus status, @Param("day") LocalDate day, @Param("term") String term,
                                      @Param("view") String view, @Param("today") LocalDate today, Pageable page);

    /** A customer's bookings still ahead: in service, or booked and not yet over. */
    @Query("select b.id from ServiceBooking b where b.customer = :customer and (b.status = com.hackathon.vehicle.entity.BookingStatus.IN_SERVICE "
            + "or (b.status = com.hackathon.vehicle.entity.BookingStatus.BOOKED and b.endDate >= :today)) order by b.startDate, b.id")
    List<Long> upcomingIds(@Param("customer") User customer, @Param("today") LocalDate today, Pageable page);

    @Query("select b.id from ServiceBooking b where b.customer = :customer and not (b.status = com.hackathon.vehicle.entity.BookingStatus.IN_SERVICE "
            + "or (b.status = com.hackathon.vehicle.entity.BookingStatus.BOOKED and b.endDate >= :today)) order by b.startDate desc, b.id desc")
    List<Long> previousIds(@Param("customer") User customer, @Param("today") LocalDate today, Pageable page);

    boolean existsByVehicle(Vehicle vehicle);
}
