package com.hackathon.complaints.dto;

import java.util.List;

/** The customer's own unfinished complaints in the same category, shown before they file another. */
public record SimilarResponse(long count, List<ComplaintResponse> items) {
}
