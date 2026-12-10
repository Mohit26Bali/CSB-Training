package com.hackathon.expense.repo;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.expense.entity.User;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsername(String username);

    boolean existsByUsername(String username);

    long countByRole(com.hackathon.expense.entity.Role role);

    /** Row lock, so one person's claims are checked for duplicates one at a time. */
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select u from User u where u.username = ?1")
    java.util.Optional<com.hackathon.expense.entity.User> findByUsernameForUpdate(String username);
}
