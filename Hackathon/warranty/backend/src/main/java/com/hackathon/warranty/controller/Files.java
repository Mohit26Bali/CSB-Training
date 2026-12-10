package com.hackathon.warranty.controller;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import com.hackathon.warranty.dto.FileContent;

/** A stored file as a response. */
final class Files {

    private Files() {
    }

    static ResponseEntity<byte[]> of(FileContent file) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(file.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(file.fileName()).build().toString())
                .body(file.data());
    }
}
