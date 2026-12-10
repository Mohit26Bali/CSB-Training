package com.hackathon.warranty.repo;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.warranty.entity.Product;
import com.hackathon.warranty.entity.User;

import jakarta.persistence.LockModeType;

public interface ProductRepository extends JpaRepository<Product, Long> {

    List<Product> findByOwnerOrderByPurchaseDateDesc(User owner);

    boolean existsBySerialNumber(String serialNumber);

    java.util.Optional<Product> findBySerialNumber(String serialNumber);

    @org.springframework.data.jpa.repository.Query("select p from Product p where p.owner = :owner and (:term is null "
            + "or lower(p.name) like :term escape '!' or lower(p.brand) like :term escape '!' or lower(p.serialNumber) like :term escape '!') "
            + "order by p.purchaseDate desc, p.id desc")
    java.util.List<Product> search(@org.springframework.data.repository.query.Param("owner") User owner,
            @org.springframework.data.repository.query.Param("term") String term, org.springframework.data.domain.Pageable pageable);

    /**
     * Row lock on the product. Filing a claim takes it first, so two claims for the same product at the same moment
     * are handled one after the other and the second sees the first.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Product p where p.id = :id")
    Optional<Product> findByIdForUpdate(@Param("id") Long id);
}
