package com.hackathon.asset.repo;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.asset.entity.Asset;
import com.hackathon.asset.entity.AssetCategory;
import com.hackathon.asset.entity.AssetStatus;
import com.hackathon.asset.entity.AssignmentStatus;

import jakarta.persistence.LockModeType;

public interface AssetRepository extends JpaRepository<Asset, Long> {

    Optional<Asset> findByAssetTag(String assetTag);

    Optional<Asset> findBySerialNumber(String serialNumber);

    List<Asset> findAllByOrderByAssetTagAsc();

    List<Asset> findByIdIn(Collection<Long> ids);

    /**
     * The register: ids first (so paging happens in SQL), filtered by status and category and searched in the tag, serial number, name, brand,
     * model and the name or username of whoever holds it. q is already lower-case, without spaces or dashes and LIKE-escaped with "!"; the
     * columns are squashed the same way, so "lt 1001" finds "LT-1001". The sort comes in with the Pageable.
     */
    @Query("""
            select a.id from Asset a
            where (:status is null or a.status = :status)
              and (:category is null or a.category = :category)
              and (:q is null
                   or replace(replace(lower(a.assetTag), ' ', ''), '-', '') like :q escape '!'
                   or replace(replace(lower(a.serialNumber), ' ', ''), '-', '') like :q escape '!'
                   or replace(replace(lower(a.name), ' ', ''), '-', '') like :q escape '!'
                   or replace(replace(lower(coalesce(a.brand, '')), ' ', ''), '-', '') like :q escape '!'
                   or replace(replace(lower(coalesce(a.model, '')), ' ', ''), '-', '') like :q escape '!'
                   or exists (select 1 from Assignment x where x.asset = a and x.status in :open
                              and (replace(replace(lower(x.employee.fullname), ' ', ''), '-', '') like :q escape '!'
                                   or replace(replace(lower(x.employee.username), ' ', ''), '-', '') like :q escape '!')))
            """)
    List<Long> registerIds(@Param("status") AssetStatus status, @Param("category") AssetCategory category, @Param("q") String q,
                           @Param("open") Collection<AssignmentStatus> open, Pageable pageable);

    @Query("select a.status, count(a) from Asset a group by a.status")
    List<Object[]> countsByStatus();

    @Query("select a.category, count(a) from Asset a where a.status not in :gone group by a.category")
    List<Object[]> countsByCategory(@Param("gone") Collection<AssetStatus> gone);

    @Query("select count(a) from Asset a where a.condition = com.hackathon.asset.entity.AssetCondition.POOR and a.status not in :gone")
    long countPoor(@Param("gone") Collection<AssetStatus> gone);

    @Query("select coalesce(sum(a.purchasePrice), 0) from Asset a where a.status not in :gone")
    BigDecimal totalValue(@Param("gone") Collection<AssetStatus> gone);

    /** Row lock: assigning, returning, editing and status changes for one asset are handled one at a time. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Asset a where a.id = :id")
    Optional<Asset> findByIdForUpdate(@Param("id") Long id);
}
