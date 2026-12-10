package com.hackathon.helpdesk.dto;

public record FileContent(String fileName, String contentType, byte[] data) {
}
