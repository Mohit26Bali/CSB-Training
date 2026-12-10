package com.hackathon.referral.controller;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import com.hackathon.referral.dto.FileContent;

/** A stored resume as a response. */
final class Pdf {

    private Pdf() {
    }

    static ResponseEntity<byte[]> of(FileContent file) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(file.fileName()).build().toString())
                .body(file.data());
    }
}
