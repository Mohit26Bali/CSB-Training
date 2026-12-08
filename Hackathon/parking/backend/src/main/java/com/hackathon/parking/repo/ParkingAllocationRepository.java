package com.hackathon.parking.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.parking.entity.ParkingAllocation;
import com.hackathon.parking.entity.ParkingSlot;
import com.hackathon.parking.entity.User;

public interface ParkingAllocationRepository extends JpaRepository<ParkingAllocation, Long> {

    /** The slot id only, so the allocation is not loaded before the slot is locked. */
    @Query("select a.slot.id from ParkingAllocation a where a.id = :id")
    Optional<Long> slotIdOf(@Param("id") Long id);

    boolean existsByEmployeeAndReleasedAtIsNull(User employee);

    boolean existsBySlotAndReleasedAtIsNull(ParkingSlot slot);

    boolean existsByVehicleNumberAndReleasedAtIsNull(String vehicleNumber);

    @EntityGraph(attributePaths = { "slot", "employee" })
    Optional<ParkingAllocation> findByEmployeeAndReleasedAtIsNull(User employee);

    @EntityGraph(attributePaths = { "slot", "employee" })
    List<ParkingAllocation> findAllByOrderByAllocatedAtDesc();

    @EntityGraph(attributePaths = { "slot", "employee" })
    List<ParkingAllocation> findByReleasedAtIsNull();

    @EntityGraph(attributePaths = { "slot", "employee" })
    List<ParkingAllocation> findByIdIn(Collection<Long> ids);

    /** Who holds these slots right now. */
    @EntityGraph(attributePaths = { "slot", "employee" })
    @Query("select a from ParkingAllocation a where a.releasedAt is null and a.slot.id in :ids")
    List<ParkingAllocation> findActiveInSlots(@Param("ids") Collection<Long> ids);

    /**
     * Allocations (or, with activeOnly false, the whole history), newest first. term is a lower-case LIKE pattern with '!' as the
     * escape, or null; slotId limits it to one slot.
     */
    @Query("select a.id from ParkingAllocation a join a.slot s join a.employee e "
            + "where (:activeOnly = false or a.releasedAt is null) and (:slotId is null or s.id = :slotId) "
            + "and (:term is null or lower(e.fullname) like :term escape '!' or lower(e.username) like :term escape '!' "
            + "or lower(a.vehicleNumber) like :term escape '!' or lower(s.code) like :term escape '!') order by a.allocatedAt desc, a.id desc")
    List<Long> allocationIds(@Param("activeOnly") boolean activeOnly, @Param("slotId") Long slotId, @Param("term") String term, Pageable page);

    @Query("select a.id from ParkingAllocation a where a.employee = :employee order by a.allocatedAt desc, a.id desc")
    List<Long> mineIds(@Param("employee") User employee, Pageable page);
}
