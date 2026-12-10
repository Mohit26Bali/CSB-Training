package com.hackathon.visitors.dto;

import java.util.List;

/** One visit with its history. */
public record VisitDetail(VisitResponse visit, List<EventResponse> events) {
}
