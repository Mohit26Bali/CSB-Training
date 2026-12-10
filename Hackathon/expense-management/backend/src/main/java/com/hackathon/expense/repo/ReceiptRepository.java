package com.hackathon.expense.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.expense.entity.Receipt;

public interface ReceiptRepository extends JpaRepository<Receipt, Long> {

    @Query("select r from Receipt r where r.expense.id = :id")
    Optional<Receipt> forExpense(@Param("id") Long expenseId);

    @Query("select count(r) > 0 from Receipt r where r.expense.id = :id")
    boolean existsFor(@Param("id") Long expenseId);

    /** Which of these claims have a file, without loading any file. */
    @Query("select r.expense.id from Receipt r where r.expense.id in :ids")
    List<Long> expenseIdsWithReceipt(@Param("ids") Collection<Long> ids);
}
