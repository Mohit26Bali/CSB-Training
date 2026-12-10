package com.hackathon.helpdesk.dto;

/** Either may be left out to keep it. */
public record TriageRequest(String category, String priority) {
}
