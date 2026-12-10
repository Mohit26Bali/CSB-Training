package com.hackathon.visitors.dto;

/** How many invitations are in each of the host's tabs, and how many of their visitors are in the building. */
public record MySummary(long upcoming, long today, long history, long all, long inside) {
}
