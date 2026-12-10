package com.hackathon.asset.dto;

/** enabled is false for someone who has left; they may still hold assets. */
public record EmployeeResponse(Long id, String username, String fullname, int activeAssets, boolean enabled) {

    public EmployeeResponse(Long id, String username, String fullname, int activeAssets) {
        this(id, username, fullname, activeAssets, true);
    }
}
