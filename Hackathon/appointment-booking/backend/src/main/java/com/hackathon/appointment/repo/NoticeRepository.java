package com.hackathon.appointment.repo;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.appointment.entity.Notice;
import com.hackathon.appointment.entity.User;

public interface NoticeRepository extends JpaRepository<Notice, Long> {

    List<Notice> findByUserOrderByCreatedAtDescIdDesc(User user, Pageable pageable);

    long countByUserAndReadAtIsNull(User user);

    @Modifying
    @Query("update Notice n set n.readAt = :now where n.user = :user and n.readAt is null")
    int markAllRead(@Param("user") User user, @Param("now") LocalDateTime now);
}
