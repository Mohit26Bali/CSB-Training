package com.hackathon.hostel.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.hostel.entity.Room;
import com.hackathon.hostel.entity.RoomType;

import jakarta.persistence.LockModeType;

public interface RoomRepository extends JpaRepository<Room, Long> {

    boolean existsByNumber(String number);

    Optional<Room> findByNumber(String number);

    List<Room> findAllByOrderByFloorAscNumberAsc();

    List<Room> findByIdIn(Collection<Long> ids);

    /** The warden's rooms, by floor then number. term is a lower-case LIKE pattern with '!' as the escape, or null. */
    @Query("select r.id from Room r where (:type is null or r.type = :type) and (:open is null or r.active = :open) "
            + "and (:floor is null or r.floor = :floor) and (:term is null or lower(r.number) like :term escape '!') order by r.floor, r.number")
    List<Long> roomIds(@Param("type") RoomType type, @Param("open") Boolean open, @Param("floor") Integer floor,
                       @Param("term") String term, Pageable page);

    /** Open rooms with at least one free bed, for students. */
    @Query("select r.id from Room r where r.active = true and (:type is null or r.type = :type) and r.capacity > "
            + "(select count(a) from RoomAllocation a where a.room = r and a.vacatedAt is null) order by r.floor, r.number")
    List<Long> freeRoomIds(@Param("type") RoomType type, Pageable page);

    /** Row lock so two admins cannot put students into the last bed at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Room r where r.id = :id")
    Optional<Room> findByIdForUpdate(@Param("id") Long id);
}
