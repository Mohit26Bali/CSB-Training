package com.hackathon.warranty.repo;

import org.springframework.data.jpa.repository.JpaRepository;

import com.hackathon.warranty.entity.ReceiptFile;

public interface ReceiptFileRepository extends JpaRepository<ReceiptFile, Long> {
}
