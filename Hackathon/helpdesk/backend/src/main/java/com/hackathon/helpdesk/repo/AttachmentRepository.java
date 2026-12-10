package com.hackathon.helpdesk.repo;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.helpdesk.dto.AttachmentInfo;
import com.hackathon.helpdesk.entity.Attachment;

public interface AttachmentRepository extends JpaRepository<Attachment, Long> {

    /** The list shown on a ticket, without loading any file. */
    @Query("select new com.hackathon.helpdesk.dto.AttachmentInfo(a.id, a.fileName, a.contentType, a.size, a.addedBy, a.addedAt)"
            + " from Attachment a where a.ticket.id = :ticketId order by a.id")
    List<AttachmentInfo> infoFor(@Param("ticketId") Long ticketId);

    @Query("select count(a) from Attachment a where a.ticket.id = :ticketId")
    long countFor(@Param("ticketId") Long ticketId);
}
