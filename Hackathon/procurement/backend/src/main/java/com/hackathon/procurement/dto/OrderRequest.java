package com.hackathon.procurement.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Size;

/** Recorded when a request is marked ORDERED: the purchase-order reference and the price really paid for the whole request. Both optional. */
public record OrderRequest(
        @Size(max = 40, message = "Order reference must be at most 40 characters") String orderReference,
        @DecimalMin(value = "0.01", message = "The price paid must be greater than zero")
        @Digits(integer = 12, fraction = 2, message = "The price paid can have at most 2 decimal places") BigDecimal actualTotal) {
}
