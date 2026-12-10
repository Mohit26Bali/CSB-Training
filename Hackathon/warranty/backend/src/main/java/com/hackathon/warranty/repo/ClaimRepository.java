package com.hackathon.warranty.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.warranty.entity.Claim;
import com.hackathon.warranty.entity.ClaimPriority;
import com.hackathon.warranty.entity.ClaimStatus;
import com.hackathon.warranty.entity.Product;
import com.hackathon.warranty.entity.User;

import jakarta.persistence.LockModeType;

public interface ClaimRepository extends JpaRepository<Claim, Long> {

    boolean existsByProductAndStatusIn(Product product, Collection<ClaimStatus> statuses);

    boolean existsByProduct(Product product);

    @EntityGraph(attributePaths = { "product", "customer" })
    List<Claim> findByProductAndIdNotOrderByCreatedAtDesc(Product product, Long id);

    /** Newest first. Every filter is optional; customerId limits the list to one person's own claims. */
    @EntityGraph(attributePaths = { "product", "customer" })
    @Query("select c from Claim c where (:customerId is null or c.customer.id = :customerId) and (:status is null or c.status = :status) "
            + "and (:priority is null or c.priority = :priority) and (:term is null or lower(c.product.name) like :term escape '!' "
            + "or lower(c.product.brand) like :term escape '!' or lower(c.product.serialNumber) like :term escape '!' "
            + "or lower(c.customer.fullname) like :term escape '!' or lower(c.customer.username) like :term escape '!' "
            + "or lower(c.issueDescription) like :term escape '!' or c.id = :numberId) order by c.createdAt desc, c.id desc")
    List<Claim> search(@Param("customerId") Long customerId, @Param("status") ClaimStatus status, @Param("priority") ClaimPriority priority,
            @Param("term") String term, @Param("numberId") Long numberId, Pageable pageable);

    /** The order the pending queue is worked in: high priority first, then whoever has waited longest. */
    @EntityGraph(attributePaths = { "product", "customer" })
    @Query("select c from Claim c where (:customerId is null or c.customer.id = :customerId) and (:status is null or c.status = :status) "
            + "and (:priority is null or c.priority = :priority) and (:term is null or lower(c.product.name) like :term escape '!' "
            + "or lower(c.product.brand) like :term escape '!' or lower(c.product.serialNumber) like :term escape '!' "
            + "or lower(c.customer.fullname) like :term escape '!' or lower(c.customer.username) like :term escape '!' "
            + "or lower(c.issueDescription) like :term escape '!' or c.id = :numberId) "
            + "order by case c.priority when com.hackathon.warranty.entity.ClaimPriority.HIGH then 0 "
            + "when com.hackathon.warranty.entity.ClaimPriority.MEDIUM then 1 else 2 end, c.createdAt, c.id")
    List<Claim> queue(@Param("customerId") Long customerId, @Param("status") ClaimStatus status, @Param("priority") ClaimPriority priority,
            @Param("term") String term, @Param("numberId") Long numberId, Pageable pageable);

    /** [status, how many], for one person or (null) everyone. */
    @Query("select c.status, count(c) from Claim c where (:customerId is null or c.customer.id = :customerId) group by c.status")
    List<Object[]> countByStatus(@Param("customerId") Long customerId);

    /** The products of this owner that currently have an open claim. */
    @Query("select c.product.id from Claim c where c.customer = :customer and c.status in :statuses")
    List<Long> findProductIdsWithClaims(@Param("customer") User customer, @Param("statuses") Collection<ClaimStatus> statuses);

    /** The products of this owner that have ever had a claim, so they can no longer be edited. */
    @Query("select c.product.id from Claim c where c.customer = :customer")
    List<Long> findAllProductIds(@Param("customer") User customer);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Claim c where c.id = :id")
    Optional<Claim> findByIdForUpdate(@Param("id") Long id);
}
