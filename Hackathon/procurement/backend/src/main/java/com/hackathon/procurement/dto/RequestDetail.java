package com.hackathon.procurement.dto;

import java.util.List;

/** One request with its history. */
public record RequestDetail(PurchaseResponse request, List<EventResponse> events) {
}
