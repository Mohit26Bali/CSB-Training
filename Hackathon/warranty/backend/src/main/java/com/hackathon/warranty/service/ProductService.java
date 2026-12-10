package com.hackathon.warranty.service;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.warranty.dto.FileContent;
import com.hackathon.warranty.dto.ProductRequest;
import com.hackathon.warranty.dto.ProductResponse;
import com.hackathon.warranty.entity.ClaimStatus;
import com.hackathon.warranty.entity.Product;
import com.hackathon.warranty.entity.ProductCategory;
import com.hackathon.warranty.entity.ReceiptFile;
import com.hackathon.warranty.entity.User;
import com.hackathon.warranty.exception.ConflictException;
import com.hackathon.warranty.exception.FieldValidationException;
import com.hackathon.warranty.exception.ResourceNotFoundException;
import com.hackathon.warranty.repo.ClaimRepository;
import com.hackathon.warranty.repo.ProductRepository;
import com.hackathon.warranty.repo.ReceiptFileRepository;
import com.hackathon.warranty.repo.UserRepository;

@Service
public class ProductService {

    private static final int MAX_AGE_YEARS = 10;

    private final ProductRepository products;
    private final ClaimRepository claims;
    private final UserRepository users;

    public static final int MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

    private final ReceiptFileRepository files;
    private final Clock clock;

    public ProductService(ProductRepository products, ClaimRepository claims, UserRepository users, ReceiptFileRepository files, Clock clock) {
        this.products = products;
        this.claims = claims;
        this.users = users;
        this.files = files;
        this.clock = clock;
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional
    public ProductResponse register(String username, ProductRequest request) {
        User owner = findUser(username);
        ProductCategory category = parseCategory(request.category());
        LocalDate today = LocalDate.now(clock);
        checkPurchaseDate(request.purchaseDate(), today);

        String serial = request.serialNumber().trim().toUpperCase(Locale.ROOT);
        Product product = new Product(owner, request.name().trim(), request.brand().trim(), category, serial,
                request.purchaseDate(), request.warrantyMonths());
        if (products.existsBySerialNumber(serial)) {
            throw serialTaken();
        }
        try {
            return ProductResponse.from(products.saveAndFlush(product), today, false);
        } catch (DataIntegrityViolationException ex) { // someone registered the same serial at the same moment
            throw serialTaken();
        }
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(readOnly = true)
    public List<ProductResponse> myProducts(String username, String search, Integer page, Integer size) {
        User owner = findUser(username);
        LocalDate today = LocalDate.now(clock);
        Set<Long> open = Set.copyOf(claims.findProductIdsWithClaims(owner, EnumSet.of(ClaimStatus.PENDING, ClaimStatus.NEEDS_INFO,
                ClaimStatus.APPROVED, ClaimStatus.IN_REPAIR)));
        Set<Long> claimed = Set.copyOf(claims.findAllProductIds(owner));
        return products.search(owner, Paging.like(search), Paging.of(page, size)).stream()
                .map(p -> ProductResponse.from(p, today, open.contains(p.getId()), !claimed.contains(p.getId())))
                .collect(Collectors.toList());
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    public List<ProductResponse> myProducts(String username, String search) {
        return myProducts(username, search, null, null);
    }

    /** Only a product nothing has been claimed on: afterwards its details are part of the record. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ProductResponse update(Long id, String username, ProductRequest request) {
        Product product = lockOwn(id, username);
        requireUnclaimed(product);
        ProductCategory category = parseCategory(request.category());
        LocalDate today = LocalDate.now(clock);
        checkPurchaseDate(request.purchaseDate(), today);
        String serial = request.serialNumber().trim().toUpperCase(Locale.ROOT);
        if (!serial.equals(product.getSerialNumber()) && products.existsBySerialNumber(serial)) {
            throw serialTaken();
        }
        product.update(request.name().trim(), request.brand().trim(), category, serial, request.purchaseDate(), request.warrantyMonths());
        return ProductResponse.from(product, today, false, true);
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void delete(Long id, String username) {
        remove(lockOwn(id, username));
    }

    /** The product that holds a serial number, so an agent can free one registered by mistake. */
    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(readOnly = true)
    public Map<String, Object> bySerial(String serial) {
        Product p = products.findBySerialNumber(serial == null ? "" : serial.trim().toUpperCase(Locale.ROOT))
                .orElseThrow(() -> new ResourceNotFoundException("No product has that serial number"));
        return Map.of("id", p.getId(), "name", p.getName(), "brand", p.getBrand(), "serialNumber", p.getSerialNumber(),
                "ownerName", p.getOwner().getFullname(), "removable", !claims.existsByProduct(p));
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void release(Long id) {
        remove(products.findByIdForUpdate(id).orElseThrow(() -> notFound(id)));
    }

    /** The proof of purchase: a PDF or photo. It can be replaced until a claim has been approved on the product. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ProductResponse uploadReceipt(Long id, String username, String fileName, byte[] data) {
        Product product = lockOwn(id, username);
        if (claims.existsByProductAndStatusIn(product, EnumSet.of(ClaimStatus.APPROVED, ClaimStatus.IN_REPAIR, ClaimStatus.COMPLETED))) {
            throw new ConflictException("A claim has already been approved with this proof of purchase, so it cannot be changed");
        }
        if (data == null || data.length == 0) {
            throw new FieldValidationException("file", "Choose a file");
        }
        if (data.length > MAX_RECEIPT_BYTES) {
            throw new FieldValidationException("file", "The file must be 5 MB or smaller");
        }
        String type = typeOf(data);
        if (type == null) {
            throw new FieldValidationException("file", "The file must be a PDF, JPEG or PNG");
        }
        LocalDateTime now = LocalDateTime.now(clock);
        ReceiptFile file = files.findById(id).orElse(null);
        if (file == null) {
            files.save(new ReceiptFile(product, data, type, now));
        } else {
            file.replace(data, type, now);
        }
        product.setReceiptFileName(safeName(fileName, type));
        LocalDate today = LocalDate.now(clock);
        return ProductResponse.from(product, today, claims.existsByProductAndStatusIn(product,
                EnumSet.of(ClaimStatus.PENDING, ClaimStatus.NEEDS_INFO)), !claims.existsByProduct(product));
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(readOnly = true)
    public FileContent myReceipt(Long id, String username) {
        return receipt(products.findById(id).filter(p -> p.getOwner().getUsername().equals(username)).orElseThrow(() -> notFound(id)));
    }

    @PreAuthorize("hasRole('SERVICE_AGENT')")
    @Transactional(readOnly = true)
    public FileContent anyReceipt(Long id) {
        return receipt(products.findById(id).orElseThrow(() -> notFound(id)));
    }

    private FileContent receipt(Product product) {
        return files.findById(product.getId())
                .map(f -> new FileContent(product.getReceiptFileName(), f.getContentType(), f.getData()))
                .orElseThrow(() -> new ResourceNotFoundException("No proof of purchase has been uploaded"));
    }

    private void remove(Product product) {
        requireUnclaimed(product);
        if (files.existsById(product.getId())) {
            files.deleteById(product.getId());
        }
        products.delete(product);
    }

    private void requireUnclaimed(Product product) {
        if (claims.existsByProduct(product)) {
            throw new ConflictException("This product has claims, so it cannot be changed or removed");
        }
    }

    private Product lockOwn(Long id, String username) {
        Product product = products.findByIdForUpdate(id).orElseThrow(() -> notFound(id));
        if (!product.getOwner().getUsername().equals(username)) {
            throw notFound(id);
        }
        return product;
    }

    private static ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Product not found with id " + id);
    }

    private static void checkPurchaseDate(LocalDate date, LocalDate today) {
        if (date.isAfter(today)) {
            throw new FieldValidationException("purchaseDate", "Purchase date cannot be in the future");
        }
        if (date.isBefore(today.minusYears(MAX_AGE_YEARS))) {
            throw new FieldValidationException("purchaseDate", "Purchase date cannot be more than " + MAX_AGE_YEARS + " years ago");
        }
    }

    /** What the file really is, from its first bytes; its name is not trusted. */
    private static String typeOf(byte[] data) {
        if (data.length > 4 && new String(data, 0, 5, StandardCharsets.US_ASCII).equals("%PDF-")) {
            return "application/pdf";
        }
        if (data.length > 7 && (data[0] & 0xff) == 0x89 && data[1] == 'P' && data[2] == 'N' && data[3] == 'G') {
            return "image/png";
        }
        if (data.length > 2 && (data[0] & 0xff) == 0xff && (data[1] & 0xff) == 0xd8 && (data[2] & 0xff) == 0xff) {
            return "image/jpeg";
        }
        return null;
    }

    private static String safeName(String name, String type) {
        String base = name == null ? "" : name.replaceAll("[^A-Za-z0-9._ -]", "_").trim().replaceAll("\\.[A-Za-z0-9]{1,5}$", "");
        if (base.isBlank()) {
            base = "receipt";
        }
        String ext = type.endsWith("pdf") ? ".pdf" : type.endsWith("png") ? ".png" : ".jpg";
        return (base.length() > 100 ? base.substring(0, 100) : base) + ext;
    }

    public List<Map<String, String>> categories() {
        return Arrays.stream(ProductCategory.values())
                .map(c -> Map.of("value", c.name(), "label", c.getLabel()))
                .collect(Collectors.toList());
    }

    private FieldValidationException serialTaken() {
        return new FieldValidationException("serialNumber", "A product with this serial number is already registered");
    }

    private User findUser(String username) {
        return users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));
    }

    private ProductCategory parseCategory(String value) {
        try {
            return ProductCategory.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new FieldValidationException("category", "Unknown category '" + value + "'");
        }
    }
}
