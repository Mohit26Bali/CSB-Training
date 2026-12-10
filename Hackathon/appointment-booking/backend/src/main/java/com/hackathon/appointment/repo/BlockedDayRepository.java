package com.hackathon.appointment.repo;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.appointment.entity.BlockedDay;
import com.hackathon.appointment.entity.Provider;

public interface BlockedDayRepository extends JpaRepository<BlockedDay, Long> {

    boolean existsByProviderAndDate(Provider provider, LocalDate date);

    List<BlockedDay> findByProviderAndDateGreaterThanEqualOrderByDate(Provider provider, LocalDate from);
}
