package com.hackathon.library.repo;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.library.entity.Book;
import com.hackathon.library.entity.Loan;
import com.hackathon.library.entity.LoanStatus;
import com.hackathon.library.entity.User;

public interface LoanRepository extends JpaRepository<Loan, Long> {

    /** The book id only, so the loan is not loaded before the book row is locked. */
    @Query("select l.book.id from Loan l where l.id = :id")
    Optional<Long> bookIdOf(@Param("id") Long id);

    long countByBookAndStatusIn(Book book, Collection<LoanStatus> statuses);

    long countByMemberAndStatusIn(User member, Collection<LoanStatus> statuses);

    long countByStatus(LoanStatus status);

    long countByStatusIn(Collection<LoanStatus> statuses);

    boolean existsByBookAndMemberAndStatusIn(Book book, User member, Collection<LoanStatus> statuses);

    boolean existsByMemberAndStatusAndDueDateBefore(User member, LoanStatus status, LocalDate day);

    @EntityGraph(attributePaths = { "book", "member" })
    List<Loan> findByMemberOrderByReservedAtDesc(User member);

    @EntityGraph(attributePaths = { "book", "member" })
    List<Loan> findAllByOrderByReservedAtDesc();

    @EntityGraph(attributePaths = { "book", "member" })
    List<Loan> findByStatusIn(Collection<LoanStatus> statuses);

    @EntityGraph(attributePaths = { "book", "member" })
    List<Loan> findByIdIn(Collection<Long> ids);

    @EntityGraph(attributePaths = { "book", "member" })
    List<Loan> findByStatusAndDueDateBeforeOrderByDueDateAsc(LoanStatus status, LocalDate day);

    @EntityGraph(attributePaths = { "book", "member" })
    List<Loan> findByStatusOrderByReservedAtAsc(LoanStatus status, Pageable page);

    interface HeldCount {
        Long getBookId();

        long getHeld();
    }

    @Query("select l.book.id as bookId, count(l) as held from Loan l where l.book.id in :ids and l.status in :statuses group by l.book.id")
    List<HeldCount> heldCounts(@Param("ids") Collection<Long> ids, @Param("statuses") Collection<LoanStatus> statuses);

    interface CategoryHeld {
        String getCategory();

        long getHeld();
    }

    @Query("select b.category as category, count(l) as held from Loan l join l.book b where l.status in :statuses group by b.category")
    List<CategoryHeld> heldByCategory(@Param("statuses") Collection<LoanStatus> statuses);

    /** The signed-in member's own reservation or loan of each of these books. */
    @EntityGraph(attributePaths = { "book", "member" })
    @Query("select l from Loan l where l.member.username = :username and l.book.id in :ids and l.status in :statuses")
    List<Loan> holdingOf(@Param("username") String username, @Param("ids") Collection<Long> ids, @Param("statuses") Collection<LoanStatus> statuses);

    @Query("select coalesce(sum(l.fine), 0) from Loan l")
    long finesTotal();

    @Query("select distinct l.member.id from Loan l where l.status = com.hackathon.library.entity.LoanStatus.ISSUED and l.dueDate < :today")
    List<Long> overdueMemberIds(@Param("today") LocalDate today);

    /** A member's own loan ids, newest first. scope: ALL, ACTIVE (reserved or issued) or HISTORY (returned or cancelled). */
    @Query("select l.id from Loan l where l.member = :member and (:status is null or l.status = :status) "
            + "and (:scope = 'ALL' or (:scope = 'ACTIVE' and l.status in (com.hackathon.library.entity.LoanStatus.RESERVED, com.hackathon.library.entity.LoanStatus.ISSUED)) "
            + "or (:scope = 'HISTORY' and l.status in (com.hackathon.library.entity.LoanStatus.RETURNED, com.hackathon.library.entity.LoanStatus.CANCELLED))) "
            + "order by l.reservedAt desc, l.id desc")
    List<Long> mineIds(@Param("member") User member, @Param("status") LoanStatus status, @Param("scope") String scope, Pageable page);

    /**
     * Everyone's loan ids. term is a lower-case LIKE pattern with '!' as the escape, or null. overdueOnly keeps issued books past their
     * due date, longest overdue first; oldestFirst puts the longest-waiting reservation first. Otherwise newest first.
     */
    @Query("select l.id from Loan l join l.book b join l.member m where (:status is null or l.status = :status) "
            + "and (:overdueOnly = false or (l.status = com.hackathon.library.entity.LoanStatus.ISSUED and l.dueDate < :today)) "
            + "and (:term is null or lower(b.title) like :term escape '!' or lower(b.author) like :term escape '!' "
            + "or lower(m.fullname) like :term escape '!' or lower(m.username) like :term escape '!') "
            + "order by case when :overdueOnly = true then l.dueDate end asc, case when :oldestFirst = true then l.reservedAt end asc, "
            + "l.reservedAt desc, l.id desc")
    List<Long> deskIds(@Param("status") LoanStatus status, @Param("overdueOnly") boolean overdueOnly, @Param("oldestFirst") boolean oldestFirst,
                       @Param("term") String term, @Param("today") LocalDate today, Pageable page);
}
