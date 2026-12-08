package com.hackathon.hostel.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.hostel.entity.Room;
import com.hackathon.hostel.entity.RoomAllocation;
import com.hackathon.hostel.entity.User;

public interface RoomAllocationRepository extends JpaRepository<RoomAllocation, Long> {

    /** The room id only, so the allocation is not loaded before the room is locked. */
    @org.springframework.data.jpa.repository.Query("select a.room.id from RoomAllocation a where a.id = :id")
    Optional<Long> roomIdOf(@org.springframework.data.repository.query.Param("id") Long id);

    boolean existsByStudentAndVacatedAtIsNull(User student);

    long countByRoomAndVacatedAtIsNull(Room room);

    @EntityGraph(attributePaths = { "room", "student" })
    Optional<RoomAllocation> findByStudentAndVacatedAtIsNull(User student);

    @EntityGraph(attributePaths = { "room", "student" })
    List<RoomAllocation> findAllByOrderByAllocatedAtDesc();

    @EntityGraph(attributePaths = { "room", "student" })
    List<RoomAllocation> findByVacatedAtIsNull();

    @EntityGraph(attributePaths = { "room", "student" })
    List<RoomAllocation> findByIdIn(Collection<Long> ids);

    /** Who lives in these rooms right now. */
    @EntityGraph(attributePaths = { "room", "student" })
    @org.springframework.data.jpa.repository.Query("select a from RoomAllocation a where a.vacatedAt is null and a.room.id in :ids order by a.allocatedAt, a.id")
    List<RoomAllocation> findActiveInRooms(@org.springframework.data.repository.query.Param("ids") Collection<Long> ids);

    /** Residents (or, with activeOnly false, the whole history), newest first. term is a lower-case LIKE pattern with '!' as the escape, or null. */
    @org.springframework.data.jpa.repository.Query("select a.id from RoomAllocation a join a.room r join a.student s "
            + "where (:activeOnly = false or a.vacatedAt is null) and (:roomId is null or r.id = :roomId) "
            + "and (:term is null or lower(s.fullname) like :term escape '!' or lower(s.username) like :term escape '!' "
            + "or lower(r.number) like :term escape '!') order by a.allocatedAt desc, a.id desc")
    List<Long> allocationIds(@org.springframework.data.repository.query.Param("activeOnly") boolean activeOnly,
                             @org.springframework.data.repository.query.Param("roomId") Long roomId,
                             @org.springframework.data.repository.query.Param("term") String term, Pageable page);

    /** (room id, residents) for every room that has someone in it. */
    @org.springframework.data.jpa.repository.Query("select a.room.id, count(a) from RoomAllocation a where a.vacatedAt is null group by a.room.id")
    List<Object[]> residentCounts();
}
