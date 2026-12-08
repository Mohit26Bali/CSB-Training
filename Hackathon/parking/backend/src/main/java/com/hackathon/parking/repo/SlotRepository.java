package com.hackathon.parking.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.parking.entity.ParkingSlot;
import com.hackathon.parking.entity.SlotStatus;

import jakarta.persistence.LockModeType;

public interface SlotRepository extends JpaRepository<ParkingSlot, Long> {

    boolean existsByCode(String code);

    List<ParkingSlot> findAllByOrderByFloorAscCodeAsc();

    boolean existsByFloor(int floor);

    List<ParkingSlot> findByIdIn(Collection<Long> ids);

    @Query("select distinct s.floor from ParkingSlot s order by s.floor")
    List<Integer> floors();

    /** The admin's slots, by floor then code. term is a lower-case LIKE pattern with '!' as the escape, or null. */
    @Query("select s.id from ParkingSlot s where (:floor is null or s.floor = :floor) and (:status is null or s.status = :status) "
            + "and (:term is null or lower(s.code) like :term escape '!') order by s.floor, s.code")
    List<Long> slotIds(@Param("floor") Integer floor, @Param("status") SlotStatus status, @Param("term") String term, Pageable page);

    /** Slots marked available that nobody holds, for employees. */
    @Query("select s.id from ParkingSlot s where s.status = com.hackathon.parking.entity.SlotStatus.AVAILABLE "
            + "and (:floor is null or s.floor = :floor) and not exists "
            + "(select 1 from ParkingAllocation a where a.slot = s and a.releasedAt is null) order by s.floor, s.code")
    List<Long> freeSlotIds(@Param("floor") Integer floor, Pageable page);

    /** Row lock so a slot can only be handed to one person. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from ParkingSlot s where s.id = :id")
    Optional<ParkingSlot> findByIdForUpdate(@Param("id") Long id);
}
