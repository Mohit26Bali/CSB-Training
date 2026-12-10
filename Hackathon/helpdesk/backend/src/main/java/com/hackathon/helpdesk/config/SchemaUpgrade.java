package com.hackathon.helpdesk.config;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import javax.sql.DataSource;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Older databases created by this app on MySQL have the enum columns (status, category, priority, role) as native MySQL ENUMs, and
 * Hibernate's "update" never changes a column's type. The new values (such as WAITING_ON_EMPLOYEE and CANCELLED) would then be refused with "Data truncated". This turns each
 * such column into plain text, once; on a database that has none (a new one, or any other kind) it does nothing. The entities now map
 * enums as text, so a new value never needs a schema change again.
 */
@Component
@Order(0)
public class SchemaUpgrade implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SchemaUpgrade.class);

    /** A column found with a native enum type. */
    public record EnumColumn(String table, String column, boolean nullable) {
    }

    private final DataSource dataSource;
    private final JdbcTemplate jdbc;

    public SchemaUpgrade(DataSource dataSource, JdbcTemplate jdbc) {
        this.dataSource = dataSource;
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) throws SQLException {
        if (!isMySql()) {
            return;
        }
        List<EnumColumn> found = jdbc.query(
                "select table_name, column_name, is_nullable from information_schema.columns where table_schema = database() and data_type = 'enum'",
                (rs, i) -> new EnumColumn(rs.getString(1), rs.getString(2), "YES".equalsIgnoreCase(rs.getString(3))));
        for (String sql : statements(found)) {
            log.info("Schema upgrade: {}", sql);
            jdbc.execute(sql);
        }
    }

    private boolean isMySql() throws SQLException {
        try (Connection c = dataSource.getConnection()) {
            String product = c.getMetaData().getDatabaseProductName().toLowerCase();
            return product.contains("mysql") || product.contains("mariadb");
        }
    }

    /** One ALTER per enum column, keeping whether it may be empty. Pure, so it can be tested without a MySQL server. */
    public static List<String> statements(List<EnumColumn> columns) {
        List<String> sql = new ArrayList<>();
        for (EnumColumn c : columns) {
            sql.add("alter table `" + c.table().replace("`", "") + "` modify column `" + c.column().replace("`", "") + "` varchar(30)"
                    + (c.nullable() ? " null" : " not null"));
        }
        return sql;
    }
}
