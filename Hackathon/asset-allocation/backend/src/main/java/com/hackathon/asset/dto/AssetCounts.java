package com.hackathon.asset.dto;

import java.util.Map;

/** How many assets are in each status, for the tabs on the register. */
public record AssetCounts(long total, Map<String, Long> byStatus) {
}
