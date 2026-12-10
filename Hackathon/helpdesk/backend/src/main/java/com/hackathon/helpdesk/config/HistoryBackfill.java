package com.hackathon.helpdesk.config;

import java.util.ArrayList;
import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * A ticket from before the history existed (or from the demo data) gets one rebuilt from its own dates. Runs after the demo data and does
 * nothing the next time.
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
        jdbc.query("select t.id, t.requester_id, t.assignee_id, t.created_at, t.resolved_at, t.closed_at, t.resolution from tickets t"
                + " where not exists (select 1 from ticket_events v where v.ticket_id = t.id)", rs -> {
            long id = rs.getLong(1);
            long requester = rs.getLong(2);
            long assignee = rs.getLong(3);
            boolean assigned = !rs.wasNull();
            rows.add(new Object[] { id, requester, "RAISED", null, rs.getTimestamp(4) });
            if (rs.getTimestamp(5) != null && assigned) {
                rows.add(new Object[] { id, assignee, "RESOLVED", rs.getString(7), rs.getTimestamp(5) });
            }
            if (rs.getTimestamp(6) != null && assigned) {
                rows.add(new Object[] { id, assignee, "CLOSED", null, rs.getTimestamp(6) });
            }
        });
        if (!rows.isEmpty()) {
            jdbc.batchUpdate("insert into ticket_events (ticket_id, actor_id, type, note, happened_at) values (?, ?, ?, ?, ?)", rows);
        }
    }
}
