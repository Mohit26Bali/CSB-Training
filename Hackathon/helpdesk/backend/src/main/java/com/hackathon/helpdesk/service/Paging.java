package com.hackathon.helpdesk.service;

import java.util.Locale;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import com.hackathon.helpdesk.exception.FieldValidationException;

/** Optional paging and LIKE searching shared by the list endpoints. Without page and size every match is returned. */
final class Paging {

    static final int DEFAULT_SIZE = 20;
    static final int MAX_SIZE = 100;

    private Paging() {
    }

    static Pageable of(Integer page, Integer size) {
        return of(page, size, Sort.unsorted());
    }

    static Pageable of(Integer page, Integer size, Sort sort) {
        if (page == null && size == null) {
            return Pageable.unpaged(sort);
        }
        if (page != null && page < 0) {
            throw new FieldValidationException("page", "Page starts at 0");
        }
        if (size != null && (size < 1 || size > MAX_SIZE)) {
            throw new FieldValidationException("size", "Size must be between 1 and " + MAX_SIZE);
        }
        return PageRequest.of(page == null ? 0 : page, size == null ? DEFAULT_SIZE : size, sort);
    }

    /** "50%_off" is searched as written, so the LIKE wildcards are escaped. Null when there is nothing to search for. */
    static String like(String search) {
        if (search == null || search.isBlank()) {
            return null;
        }
        return "%" + search.trim().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }
}
