package com.hackathon.maintenance.dto;

import java.util.List;

/** Active requests that already cover the same kind of problem in the same place. Nothing about who reported them. */
public record SimilarResponse(long count, List<Item> items) {

    public record Item(String number, String status, String description, int reports, long ageDays) {
    }
}
