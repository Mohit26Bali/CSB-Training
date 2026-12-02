package com.hackathon.vehicle.repo;

import java.util.Collection;
import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.vehicle.entity.User;
import com.hackathon.vehicle.entity.Vehicle;

public interface VehicleRepository extends JpaRepository<Vehicle, Long> {

    boolean existsByNumber(String number);

    @EntityGraph(attributePaths = "owner")
    List<Vehicle> findByIdIn(Collection<Long> ids);

    /** Vehicle ids by number. term is a lower-case LIKE pattern without spaces, with '!' as the escape, or null. */
    @Query("select v.id from Vehicle v join v.owner o where :term is null or lower(v.number) like :term escape '!' "
            + "or replace(lower(v.make), ' ', '') like :term escape '!' or replace(lower(v.model), ' ', '') like :term escape '!' "
            + "or replace(lower(o.fullname), ' ', '') like :term escape '!' or lower(o.username) like :term escape '!' order by v.number")
    List<Long> searchIds(@Param("term") String term, Pageable page);

    @EntityGraph(attributePaths = "owner")
    List<Vehicle> findByOwnerOrderByIdDesc(User owner);

    @EntityGraph(attributePaths = "owner")
    List<Vehicle> findAllByOrderByNumberAsc();
}
