package com.hackathon.expense.dto;

import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

/** One payment covering one or more approved claims. */
public record PaymentRequest(
        @NotEmpty(message = "Choose at least one claim") @Size(max = 100, message = "Pay at most 100 claims at once") List<Long> ids,
        @NotBlank(message = "Give the payment reference") @Size(max = 60, message = "Reference must be at most 60 characters") String reference) {
}
