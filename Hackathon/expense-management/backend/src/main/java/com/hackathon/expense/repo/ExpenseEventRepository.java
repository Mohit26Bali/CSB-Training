package com.hackathon.expense.repo;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.expense.entity.Expense;
import com.hackathon.expense.entity.ExpenseEvent;

public interface ExpenseEventRepository extends JpaRepository<ExpenseEvent, Long> {

    List<ExpenseEvent> findByExpenseOrderByHappenedAtAscIdAsc(Expense expense);
}
