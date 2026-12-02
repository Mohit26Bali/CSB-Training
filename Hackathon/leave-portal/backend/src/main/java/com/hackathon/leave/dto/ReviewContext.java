package com.hackathon.leave.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * What a manager needs beside a pending request. remaining: days of this type not yet used by approved leave in that year;
 * remainingAfter: what is left if this request is approved (both null for unlimited types). alsoAway: other people's approved
 * leave touching the same dates. It informs the decision; it blocks nothing.
 */
public record ReviewContext(Integer remaining, Integer remainingAfter, List<Away> alsoAway) {

    public record Away(String employeeName, LocalDate startDate, LocalDate endDate) {
    }
}
