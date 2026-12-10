package com.hackathon.helpdesk.dto;

import java.time.LocalDateTime;

public record AttachmentInfo(Long id, String fileName, String contentType, long size, String addedBy, LocalDateTime addedAt) {
}
