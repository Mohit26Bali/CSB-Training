package com.hackathon.asset.repo;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.hackathon.asset.entity.Role;
import com.hackathon.asset.entity.User;

import jakarta.persistence.LockModeType;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsername(String username);

    boolean existsByUsername(String username);

    long countByRole(Role role);

    List<User> findByRoleOrderByFullnameAsc(Role role);

    /** Row lock on the employee, so the limit on how many assets one person holds is checked one request at a time. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.username = :username")
    Optional<User> findByUsernameForUpdate(@Param("username") String username);

    /**
     * Employees, ids first. mode is ACTIVE (can be given assets), LEAVERS (switched off but still holding assets) or FORMER (all switched off).
     * q is squashed and LIKE-escaped like the register's.
     */
    @Query("""
            select u.id from User u
            where u.role = com.hackathon.asset.entity.Role.EMPLOYEE
              and ((:mode = 'ACTIVE' and u.enabled = true)
                   or (:mode = 'FORMER' and u.enabled = false)
                   or (:mode = 'LEAVERS' and u.enabled = false
                       and exists (select 1 from Assignment x where x.employee = u and x.status in :open)))
              and (:q is null
                   or replace(replace(lower(u.fullname), ' ', ''), '-', '') like :q escape '!'
                   or replace(replace(lower(u.username), ' ', ''), '-', '') like :q escape '!')
            order by u.fullname, u.id
            """)
    List<Long> employeeIds(@Param("mode") String mode, @Param("q") String q, @Param("open") java.util.Collection<com.hackathon.asset.entity.AssignmentStatus> open,
                           org.springframework.data.domain.Pageable pageable);

    /** Row lock by id, for switching an employee on or off while nobody is handing them an asset. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> findByIdForUpdate(@Param("id") Long id);

    List<User> findByIdIn(java.util.Collection<Long> ids);
}
