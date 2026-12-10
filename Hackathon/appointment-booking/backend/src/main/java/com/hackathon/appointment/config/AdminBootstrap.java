package com.hackathon.appointment.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import com.hackathon.appointment.entity.Role;
import com.hackathon.appointment.entity.User;
import com.hackathon.appointment.repo.UserRepository;

/** A real installation has no demo accounts, so its first administrator comes from ADMIN_USERNAME and ADMIN_PASSWORD. */
@Component
@Order(15)
public class AdminBootstrap implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final String username;
    private final String password;

    public AdminBootstrap(UserRepository users, PasswordEncoder encoder, @Value("${app.admin.username:}") String username,
                          @Value("${app.admin.password:}") String password) {
        this.users = users;
        this.encoder = encoder;
        this.username = username;
        this.password = password;
    }

    @Override
    public void run(String... args) {
        if (username.isBlank() || password.isBlank() || users.countByRole(Role.ADMIN) > 0 || users.existsByUsername(username)) {
            return;
        }
        if (password.length() < 12) {
            log.warn("ADMIN_PASSWORD is shorter than 12 characters, so no administrator was created");
            return;
        }
        users.save(new User(username, encoder.encode(password), "Administrator", Role.ADMIN));
        log.info("Created the administrator account '{}'", username);
    }
}
