package com.hackathon.expense.config;

import java.util.ArrayList;
import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * A claim from before the history existed (or from the demo data) gets one rebuilt from its own dates, so the history is not empty. Runs after
 * the demo data and does nothing the next time.
 */
@Component
@Order(20)
public class HistoryBackfill implements ApplicationRunner {

    private final JdbcTemplate jdbc;

    public HistoryBackfill(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        List<Object[]> rows = new ArrayList<>();
        jdbc.query("select e.id, u.username, e.status, e.submitted_at, e.decided_by, e.decided_at, e.rejection_reason from expenses e"
                + " join users u on u.id = e.employee_id where not exists (select 1 from expense_events v where v.expense_id = e.id)", rs -> {
            long id = rs.getLong(1);
            rows.add(new Object[] { id, "PENDING", rs.getString(2), "Submitted", rs.getTimestamp(4) });
            if (rs.getTimestamp(6) != null) {
                String status = rs.getString(3);
                rows.add(new Object[] { id, status, rs.getString(5), "REJECTED".equals(status) ? rs.getString(7) : "Approved", rs.getTimestamp(6) });
            }
        });
        if (!rows.isEmpty()) {
            jdbc.batchUpdate("insert into expense_events (expense_id, status, actor, note, happened_at) values (?, ?, ?, ?, ?)", rows);
        }
    }
}
