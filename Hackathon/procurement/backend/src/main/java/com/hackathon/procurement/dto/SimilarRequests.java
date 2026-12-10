package com.hackathon.procurement.dto;

import java.util.List;

/** The requester's own unfinished requests in a category: how many, and the newest few. */
public record SimilarRequests(int count, List<PurchaseResponse> items) {
}
