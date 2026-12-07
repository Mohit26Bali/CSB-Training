package com.hackathon.library.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;

import com.hackathon.library.entity.Loan;

/**
 * overdue / daysOverdue / fine: for an ISSUED loan the fine is what it would cost if returned today.
 * The last five fields were added later: daysWaiting (a reservation, in whole days), memberHasOverdue (only on the desk's list, only
 * for a reservation: the member still has a book overdue), and who cancelled, when and why.
 */
public record LoanResponse(Long id, Long bookId, String bookTitle, String bookAuthor, String category,
                           String memberUsername, String memberName, String status, LocalDateTime reservedAt,
                           LocalDateTime issuedAt, LocalDate dueDate, LocalDateTime returnedAt, boolean overdue,
                           long daysOverdue, int fine, String issuedBy, String returnedBy, long daysWaiting,
                           boolean memberHasOverdue, String cancelledBy, LocalDateTime cancelledAt, String cancelReason) {

    public static LoanResponse from(Loan l, long daysOverdue, int fine, long daysWaiting, boolean memberHasOverdue) {
        return new LoanResponse(l.getId(), l.getBook().getId(), l.getBook().getTitle(), l.getBook().getAuthor(),
                l.getBook().getCategory(), l.getMember().getUsername(), l.getMember().getFullname(), l.getStatus().name(),
                l.getReservedAt(), l.getIssuedAt(), l.getDueDate(), l.getReturnedAt(), daysOverdue > 0, daysOverdue, fine,
                l.getIssuedBy(), l.getReturnedBy(), daysWaiting, memberHasOverdue, l.getCancelledBy(), l.getCancelledAt(),
                l.getCancelReason());
    }
}
