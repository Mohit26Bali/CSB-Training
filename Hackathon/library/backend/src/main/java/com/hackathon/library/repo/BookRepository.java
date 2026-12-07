package com.hackathon.library.repo;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.library.entity.Book;
import com.hackathon.library.entity.LoanStatus;

import jakarta.persistence.LockModeType;

public interface BookRepository extends JpaRepository<Book, Long> {

    boolean existsByIsbn(String isbn);

    List<Book> findAllByOrderByTitleAsc();

    List<Book> findByIdIn(Collection<Long> ids);

    /** Row lock: reserving, issuing, returning and changing the copies of one book happen one at a time. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from Book b where b.id = :id")
    Optional<Book> findByIdForUpdate(@Param("id") Long id);

    @Query("select distinct b.category from Book b order by b.category")
    List<String> categories();

    @Query("select coalesce(sum(b.totalCopies), 0) from Book b")
    long totalCopies();

    interface CategoryTotals {
        String getCategory();

        long getTitles();

        long getCopies();
    }

    @Query("select b.category as category, count(b) as titles, sum(b.totalCopies) as copies from Book b group by b.category order by b.category")
    List<CategoryTotals> totalsByCategory();

    /**
     * Book ids by title or author or ISBN, optionally in one category (given in lower case) and only where a copy is free, by title.
     * term is a lower-case LIKE pattern and isbn a digits pattern, both with '!' as the escape; either may be null.
     */
    @Query("select b.id from Book b where (:category is null or lower(b.category) = :category) "
            + "and (:term is null or lower(b.title) like :term escape '!' or lower(b.author) like :term escape '!' "
            + "or (:isbn is not null and b.isbn like :isbn escape '!')) "
            + "and (:availableOnly = false or b.totalCopies > (select count(l) from Loan l where l.book = b and l.status in :holding)) "
            + "order by b.title, b.id")
    List<Long> searchIds(@Param("category") String category, @Param("term") String term, @Param("isbn") String isbn,
                         @Param("availableOnly") boolean availableOnly, @Param("holding") Collection<LoanStatus> holding, Pageable page);
}
