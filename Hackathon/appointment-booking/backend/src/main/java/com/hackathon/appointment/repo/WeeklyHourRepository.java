package com.hackathon.appointment.repo;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.appointment.entity.Provider;
import com.hackathon.appointment.entity.WeeklyHour;

public interface WeeklyHourRepository extends JpaRepository<WeeklyHour, Long> {

    List<WeeklyHour> findByProviderOrderByDayOfWeekAscFromTimeAsc(Provider provider);

    void deleteByProvider(Provider provider);
}
