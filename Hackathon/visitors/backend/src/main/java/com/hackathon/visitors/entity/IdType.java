package com.hackathon.visitors.entity;

/** What the guard looked at. Only the last four characters of its number are ever stored. */
public enum IdType {
    AADHAAR,
    PAN,
    PASSPORT,
    DRIVING_LICENCE,
    VOTER_ID,
    OTHER
}
