package com.hackathon.warranty.dto;

public record FileContent(String fileName, String contentType, byte[] data) {
}
