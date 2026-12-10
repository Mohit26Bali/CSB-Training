package com.hackathon.procurement.repo;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.procurement.entity.ItemCategory;
import com.hackathon.procurement.entity.PurchaseRequest;
import com.hackathon.procurement.entity.RequestStatus;

import jakarta.persistence.LockModeType;

public interface PurchaseRequestRepository extends JpaRepository<PurchaseRequest, Long> {

    /** The money a request stands for: the price paid once known, otherwise the estimate. */
    String AMOUNT = "coalesce(r.actualTotal, r.estimatedUnitCost * r.quantity)";

    /** Approved in [from, to) and still committed (approved, ordered, delivered). */
    String COMMITTED = " r.decidedAt >= :from and r.decidedAt < :to and r.status in ("
            + "com.hackathon.procurement.entity.RequestStatus.APPROVED, com.hackathon.procurement.entity.RequestStatus.ORDERED, "
            + "com.hackathon.procurement.entity.RequestStatus.DELIVERED)";

    /** Newest first. Every filter is optional; employeeId limits the list to one person's own requests. */
    @EntityGraph(attributePaths = "employee")
    @Query("select r from PurchaseRequest r where (:employeeId is null or r.employee.id = :employeeId) "
            + "and (:status is null or r.status = :status) and (:category is null or r.category = :category) "
            + "and (:term is null or lower(r.itemName) like :term escape '!' or lower(r.justification) like :term escape '!' "
            + "or lower(r.employee.fullname) like :term escape '!' or lower(r.employee.username) like :term escape '!' "
            + "or r.id = :numberId) order by r.submittedAt desc, r.id desc")
    List<PurchaseRequest> search(@Param("employeeId") Long employeeId, @Param("status") RequestStatus status,
            @Param("category") ItemCategory category, @Param("term") String term, @Param("numberId") Long numberId, Pageable pageable);

    List<PurchaseRequest> findByEmployeeIdAndCategoryAndStatusInOrderBySubmittedAtDesc(Long employeeId, ItemCategory category,
            List<RequestStatus> statuses);

    /** [status, how many, total amount], for one person or (null) everyone. */
    @Query("select r.status, count(r), sum(" + AMOUNT + ") from PurchaseRequest r "
            + "where (:employeeId is null or r.employee.id = :employeeId) group by r.status")
    List<Object[]> totalsByStatus(@Param("employeeId") Long employeeId);

    /** [category, how many, total amount] committed in the period. */
    @Query("select r.category, count(r), sum(" + AMOUNT + ") from PurchaseRequest r where" + COMMITTED + " group by r.category")
    List<Object[]> committedByCategory(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /** What the period has committed, leaving out one request (0 to leave out none). */
    @Query("select coalesce(sum(" + AMOUNT + "), 0) from PurchaseRequest r where" + COMMITTED + " and r.id <> :except")
    BigDecimal committedTotal(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to, @Param("except") Long except);

    @Query("select min(r.submittedAt) from PurchaseRequest r where r.status = com.hackathon.procurement.entity.RequestStatus.PENDING")
    Optional<LocalDateTime> oldestPending();

    /** Row lock so two people cannot move the same request at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from PurchaseRequest r where r.id = :id")
    Optional<PurchaseRequest> findByIdForUpdate(@Param("id") Long id);
}
