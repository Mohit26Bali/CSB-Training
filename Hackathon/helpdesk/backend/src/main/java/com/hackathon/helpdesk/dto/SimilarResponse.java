package com.hackathon.helpdesk.dto;

import java.util.List;

public record SimilarResponse(long count, List<TicketResponse> items) {
}
