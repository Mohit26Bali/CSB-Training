package com.hackathon.expense.dto;

public record ReceiptFile(String fileName, String contentType, byte[] data) {
}
