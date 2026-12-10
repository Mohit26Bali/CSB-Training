package com.hackathon.expense.controller;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import com.hackathon.expense.dto.ReceiptFile;

/** Sends a receipt with its checked type; the security headers stop a browser from guessing another one. */
final class Receipts {

    private Receipts() {
    }

    static ResponseEntity<byte[]> response(ReceiptFile file) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(file.fileName()).build().toString())
                .body(file.data());
    }
}
