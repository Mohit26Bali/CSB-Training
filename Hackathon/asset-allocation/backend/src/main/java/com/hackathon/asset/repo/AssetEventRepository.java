package com.hackathon.asset.repo;

import java.util.Collection;
import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.asset.entity.AssetEvent;

public interface AssetEventRepository extends JpaRepository<AssetEvent, Long> {

    /** Newest first. */
    @Query("select e from AssetEvent e where e.asset.id = :assetId order by e.happenedAt desc, e.id desc")
    List<AssetEvent> forAsset(@Param("assetId") Long assetId, Pageable pageable);

    long countByAssetIdIn(Collection<Long> assetIds);

    @Query("select e.asset.id from AssetEvent e")
    List<Long> assetIdsWithEvents();
}
