package com.hackathon.asset.dto;

import com.hackathon.asset.entity.AssetCondition;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** sendToRepair puts the asset straight into repair instead of making it available. */
public record AcceptBody(
        @NotNull(message = "Record the condition it came back in") AssetCondition condition,
        @Size(max = 300, message = "Note must be at most 300 characters") String note,
        Boolean sendToRepair) {

    public AcceptBody(AssetCondition condition, String note) {
        this(condition, note, null);
    }

    public boolean repair() {
        return Boolean.TRUE.equals(sendToRepair);
    }
}
