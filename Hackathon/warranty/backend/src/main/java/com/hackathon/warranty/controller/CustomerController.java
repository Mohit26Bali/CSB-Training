package com.hackathon.warranty.controller;

import java.io.IOException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import com.hackathon.warranty.dto.ClaimActions;
import com.hackathon.warranty.dto.ClaimDetail;
import com.hackathon.warranty.dto.StatusCount;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.hackathon.warranty.dto.ClaimRequest;
import com.hackathon.warranty.dto.ClaimResponse;
import com.hackathon.warranty.dto.ProductRequest;
import com.hackathon.warranty.dto.ProductResponse;
import com.hackathon.warranty.entity.ClaimStatus;
import com.hackathon.warranty.service.ClaimService;
import com.hackathon.warranty.service.ProductService;

import jakarta.validation.Valid;

/** Customer endpoints: a customer only ever registers, sees and claims on their own products. */
@RestController
@RequestMapping("/api")
public class CustomerController {

    private final ProductService productService;
    private final ClaimService claimService;

    public CustomerController(ProductService productService, ClaimService claimService) {
        this.productService = productService;
        this.claimService = claimService;
    }

    @GetMapping("/products/categories")
    public List<Map<String, String>> categories() {
        return productService.categories();
    }

    @PostMapping("/products")
    public ResponseEntity<ProductResponse> register(@Valid @RequestBody ProductRequest body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(productService.register(authentication.getName(), body));
    }

    @GetMapping("/products/my")
    public List<ProductResponse> myProducts(@RequestParam(required = false) String search, @RequestParam(required = false) Integer page,
                                            @RequestParam(required = false) Integer size, Authentication authentication) {
        return productService.myProducts(authentication.getName(), search, page, size);
    }

    @PutMapping("/products/{id}")
    public ProductResponse update(@PathVariable Long id, @Valid @RequestBody ProductRequest body, Authentication authentication) {
        return productService.update(id, authentication.getName(), body);
    }

    @DeleteMapping("/products/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, Authentication authentication) {
        productService.delete(id, authentication.getName());
        return ResponseEntity.noContent().build();
    }

    /** The file itself is the request body; its content decides what it is. */
    @PostMapping("/products/{id}/receipt")
    public ProductResponse upload(@PathVariable Long id, @RequestParam(required = false) String name, HttpServletRequest request,
                                  Authentication authentication) throws IOException {
        byte[] data = request.getInputStream().readNBytes(ProductService.MAX_RECEIPT_BYTES + 1);
        return productService.uploadReceipt(id, authentication.getName(), name, data);
    }

    @GetMapping("/products/{id}/receipt")
    public ResponseEntity<byte[]> receipt(@PathVariable Long id, Authentication authentication) {
        return Files.of(productService.myReceipt(id, authentication.getName()));
    }

    @PostMapping("/claims")
    public ResponseEntity<ClaimResponse> file(@Valid @RequestBody ClaimRequest body, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(claimService.file(authentication.getName(), body));
    }

    @GetMapping("/claims/my")
    public List<ClaimResponse> myClaims(@RequestParam(required = false) ClaimStatus status, @RequestParam(required = false) String search,
                                        @RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size,
                                        Authentication authentication) {
        return claimService.myClaims(authentication.getName(), status, search, page, size);
    }

    @GetMapping("/claims/my/summary")
    public List<StatusCount> summary(Authentication authentication) {
        return claimService.mySummary(authentication.getName());
    }

    @GetMapping("/claims/{id}")
    public ClaimDetail one(@PathVariable Long id, Authentication authentication) {
        return claimService.myClaim(id, authentication.getName());
    }

    @PostMapping("/claims/{id}/withdraw")
    public ClaimResponse withdraw(@PathVariable Long id, @Valid @RequestBody(required = false) ClaimActions.Withdraw body,
                                  Authentication authentication) {
        return claimService.withdraw(id, body == null ? null : body.reason(), authentication.getName());
    }

    @PostMapping("/claims/{id}/messages")
    public ClaimResponse message(@PathVariable Long id, @Valid @RequestBody ClaimActions.Message body, Authentication authentication) {
        return claimService.customerMessage(id, body.text(), authentication.getName());
    }
}
