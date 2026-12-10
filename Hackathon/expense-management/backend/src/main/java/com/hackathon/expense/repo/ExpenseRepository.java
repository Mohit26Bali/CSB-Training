package com.hackathon.expense.repo;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.expense.entity.Expense;
import com.hackathon.expense.entity.ExpenseCategory;
import com.hackathon.expense.entity.ExpenseStatus;

import jakarta.persistence.LockModeType;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    @EntityGraph(attributePaths = "employee")
    List<Expense> findByIdIn(Collection<Long> ids);

    /**
     * Claims newest first, ids first so paging happens in SQL. owner limits it to one person's; q is lower-case and LIKE-escaped with "!" and
     * matches the description and the claimant's name or username.
     */
    @Query("select e.id from Expense e where (:owner is null or e.employee.username = :owner) and e.status in :statuses"
            + " and (:category is null or e.category = :category)"
            + " and (:q is null or lower(e.description) like :q escape '!' or lower(e.employee.fullname) like :q escape '!'"
            + "      or lower(e.employee.username) like :q escape '!')"
            + " order by e.submittedAt desc, e.id desc")
    List<Long> searchIds(@Param("owner") String owner, @Param("statuses") Collection<ExpenseStatus> statuses,
                         @Param("category") ExpenseCategory category, @Param("q") String q, Pageable pageable);

    /** Of these claims, the ones where the same person claimed the same date, category and amount more than once. */
    @Query("select e.id from Expense e where e.id in :ids and exists (select 1 from Expense o where o.id <> e.id and o.employee = e.employee"
            + " and o.expenseDate = e.expenseDate and o.category = e.category and o.amount = e.amount and o.status not in :dead)")
    List<Long> duplicatesAmong(@Param("ids") Collection<Long> ids, @Param("dead") Collection<ExpenseStatus> dead);

    @Query("select count(e) from Expense e where e.employee.username = :owner and e.expenseDate = :date and e.category = :category"
            + " and e.amount = :amount and e.status not in :dead and (:self is null or e.id <> :self)")
    long countSame(@Param("owner") String owner, @Param("date") LocalDate date, @Param("category") ExpenseCategory category,
                   @Param("amount") BigDecimal amount, @Param("dead") Collection<ExpenseStatus> dead, @Param("self") Long self);

    /** status, how many, total amount. */
    @Query("select e.status, count(e), coalesce(sum(e.amount), 0) from Expense e where (:owner is null or e.employee.username = :owner) group by e.status")
    List<Object[]> totalsByStatus(@Param("owner") String owner);

    @Query("select e.category, count(e), coalesce(sum(e.amount), 0) from Expense e where e.status in :statuses group by e.category")
    List<Object[]> totalsByCategory(@Param("statuses") Collection<ExpenseStatus> statuses);

    @Query("select min(e.submittedAt) from Expense e where e.status in :statuses")
    java.time.LocalDateTime oldest(@Param("statuses") Collection<ExpenseStatus> statuses);

    @EntityGraph(attributePaths = "employee")
    @Query("select e from Expense e where e.status in :statuses and e.expenseDate between :from and :to order by e.expenseDate, e.id")
    List<Expense> forExport(@Param("statuses") Collection<ExpenseStatus> statuses, @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** Row lock so two people cannot change the same claim at once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Expense e where e.id = :id")
    Optional<Expense> findByIdForUpdate(@Param("id") Long id);
}
