package com.hackathon.asset.service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.asset.dto.AcceptBody;
import com.hackathon.asset.dto.AssetBody;
import com.hackathon.asset.dto.AssetCounts;
import com.hackathon.asset.dto.AssetDashboard;
import com.hackathon.asset.dto.AssetResponse;
import com.hackathon.asset.dto.AssignBody;
import com.hackathon.asset.dto.AssignmentResponse;
import com.hackathon.asset.dto.Count;
import com.hackathon.asset.dto.EmployeeResponse;
import com.hackathon.asset.dto.EventResponse;
import com.hackathon.asset.dto.TransferBody;
import com.hackathon.asset.entity.Asset;
import com.hackathon.asset.entity.AssetCategory;
import com.hackathon.asset.entity.AssetCondition;
import com.hackathon.asset.entity.AssetEvent;
import com.hackathon.asset.entity.AssetStatus;
import com.hackathon.asset.entity.Assignment;
import com.hackathon.asset.entity.AssignmentStatus;
import com.hackathon.asset.entity.EventType;
import com.hackathon.asset.entity.Role;
import com.hackathon.asset.entity.User;
import com.hackathon.asset.exception.BusinessRuleException;
import com.hackathon.asset.exception.ConflictException;
import com.hackathon.asset.exception.FieldValidationException;
import com.hackathon.asset.exception.ForbiddenActionException;
import com.hackathon.asset.exception.InvalidStatusException;
import com.hackathon.asset.exception.ResourceNotFoundException;
import com.hackathon.asset.repo.AssetEventRepository;
import com.hackathon.asset.repo.AssetRepository;
import com.hackathon.asset.repo.AssignmentRepository;
import com.hackathon.asset.repo.UserRepository;

/**
 * Assets, who holds them and the way they come back. Every change to an asset first takes that asset's row lock (under READ_COMMITTED, and
 * before the assignment is loaded), so an asset can never be handed to two people, and a return request and its check-in cannot cross.
 * Where an employee row is locked too, the order is always asset first, then employee. Every change is written to the asset's change log.
 */
@Service
public class AssetService {

    static final int MAX_ASSETS_PER_EMPLOYEE = 5;
    private static final Set<AssignmentStatus> ACTIVE = EnumSet.of(AssignmentStatus.ASSIGNED, AssignmentStatus.RETURN_REQUESTED);
    private static final Set<AssignmentStatus> CLOSED = EnumSet.complementOf(EnumSet.copyOf(ACTIVE));
    /** Assets that are no longer part of the stock: left out of the value and the category figures. */
    private static final Set<AssetStatus> GONE = EnumSet.of(AssetStatus.RETIRED, AssetStatus.LOST);
    private static final Map<AssetStatus, Set<AssetStatus>> MOVES = Map.of(
            AssetStatus.AVAILABLE, EnumSet.of(AssetStatus.IN_REPAIR, AssetStatus.RETIRED),
            AssetStatus.IN_REPAIR, EnumSet.of(AssetStatus.AVAILABLE, AssetStatus.RETIRED),
            AssetStatus.LOST, EnumSet.of(AssetStatus.RETIRED));
    private static final Map<String, Sort> SORTS = Map.of(
            "tag", Sort.by("assetTag"),
            "name", Sort.by("name"),
            "newest", Sort.by(Sort.Direction.DESC, "id"),
            "price", Sort.by(Sort.Direction.DESC, "purchasePrice"));
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    private final AssetRepository assets;
    private final AssignmentRepository assignments;
    private final UserRepository users;
    private final AssetEventRepository events;
    private final Clock clock;
    private final int maxLoanDays;
    private final int cancelHours;

    public AssetService(AssetRepository assets, AssignmentRepository assignments, UserRepository users, AssetEventRepository events, Clock clock,
                        @Value("${app.loan.max-days:366}") int maxLoanDays, @Value("${app.cancel-window-hours:24}") int cancelHours) {
        this.assets = assets;
        this.assignments = assignments;
        this.users = users;
        this.events = events;
        this.clock = clock;
        this.maxLoanDays = maxLoanDays;
        this.cancelHours = cancelHours;
    }

    // ---------- admin: the register ----------

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public List<AssetResponse> assets(AssetStatus status, AssetCategory category, String search) {
        return register(status, category, search, null, null, null);
    }

    /** The register, filtered by status and category, searched by tag, serial number, name, brand, model or holder, sorted and paged. */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public List<AssetResponse> assets(AssetStatus status, AssetCategory category, String search, String sort, Integer page, Integer size) {
        return register(status, category, search, sort, page, size);
    }

    private List<AssetResponse> register(AssetStatus status, AssetCategory category, String search, String sort, Integer page, Integer size) {
        Sort order = SORTS.get(sort == null || sort.isBlank() ? "tag" : sort);
        if (order == null) {
            throw new FieldValidationException("sort", "Sort by tag, name, newest or price");
        }
        Pageable pageable = Paging.of(page, size, order.and(Sort.by("id")));
        List<Long> ids = assets.registerIds(status, category, Paging.like(squash(search)), ACTIVE, pageable);
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Asset> byId = assets.findByIdIn(ids).stream().collect(Collectors.toMap(Asset::getId, Function.identity()));
        Map<Long, Assignment> holders = assignments.findByAssetIdInAndStatusIn(ids, ACTIVE).stream()
                .collect(Collectors.toMap(a -> a.getAsset().getId(), a -> a, (a, b) -> b));
        return ids.stream().map(id -> AssetResponse.of(byId.get(id), holders.get(id))).toList();
    }

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public AssetCounts counts() {
        Map<String, Long> byStatus = countsByStatus();
        return new AssetCounts(byStatus.values().stream().mapToLong(Long::longValue).sum(), byStatus);
    }

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public AssetResponse asset(Long id) {
        Asset asset = assets.findById(id).orElseThrow(() -> assetNotFound(id));
        return view(asset);
    }

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional
    public AssetResponse createAsset(AssetBody body) {
        String tag = body.assetTag().trim().toUpperCase(Locale.ROOT);
        String serial = body.serialNumber().trim().toUpperCase(Locale.ROOT);
        requireUnique(null, tag, serial);
        validatePurchase(body);
        try {
            Asset saved = assets.saveAndFlush(new Asset(tag, serial, body.name().trim(), body.category(), clean(body.brand()), clean(body.model()),
                    body.purchaseDate(), body.purchasePrice(), body.condition(), clean(body.notes())));
            log(saved, EventType.REGISTERED, signedIn(), "Registered in " + words(saved.getCondition()) + " condition");
            return AssetResponse.of(saved, null);
        } catch (DataIntegrityViolationException e) {
            throw new FieldValidationException("assetTag", "An asset with that tag or serial number already exists");
        }
    }

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssetResponse updateAsset(Long id, AssetBody body) {
        Asset asset = assets.findByIdForUpdate(id).orElseThrow(() -> assetNotFound(id));
        if (asset.getStatus() == AssetStatus.RETIRED) {
            throw new BusinessRuleException("A retired asset is read-only");
        }
        String tag = body.assetTag().trim().toUpperCase(Locale.ROOT);
        String serial = body.serialNumber().trim().toUpperCase(Locale.ROOT);
        requireUnique(id, tag, serial);
        validatePurchase(body);
        String changes = changes(asset, tag, serial, body);
        asset.update(tag, serial, body.name().trim(), body.category(), clean(body.brand()), clean(body.model()), body.purchaseDate(),
                body.purchasePrice(), body.condition(), clean(body.notes()));
        if (!changes.isEmpty()) {
            log(asset, EventType.EDITED, signedIn(), changes);
        }
        return view(asset);
    }

    /** AVAILABLE and IN_REPAIR can be swapped, either can be retired for good (so can a lost one); held assets must come back first. */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssetResponse changeStatus(Long id, AssetStatus to) {
        Asset asset = assets.findByIdForUpdate(id).orElseThrow(() -> assetNotFound(id));
        AssetStatus from = asset.getStatus();
        if (from == AssetStatus.ASSIGNED || from == AssetStatus.RETURN_REQUESTED) {
            throw new BusinessRuleException("This asset is with an employee. It must be returned before its status can change");
        }
        if (from == AssetStatus.RETIRED) {
            throw new InvalidStatusException("A retired asset cannot be used again");
        }
        if (to == AssetStatus.LOST) {
            throw new InvalidStatusException("Use \"mark as lost\" to record a lost or stolen asset");
        }
        if (from == AssetStatus.LOST && to == AssetStatus.AVAILABLE) {
            throw new InvalidStatusException("Use \"mark as found\" to bring a lost asset back");
        }
        if (!MOVES.getOrDefault(from, Set.of()).contains(to)) {
            throw new InvalidStatusException("An asset that is " + from + " cannot be moved to " + to);
        }
        asset.setStatus(to);
        log(asset, EventType.STATUS_CHANGED, signedIn(), words(from) + " → " + words(to));
        return AssetResponse.of(asset, null);
    }

    /** Lost or stolen. Whoever held it is no longer holding it, and the history says so. */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssetResponse markLost(String admin, Long id, String note) {
        Asset asset = assets.findByIdForUpdate(id).orElseThrow(() -> assetNotFound(id));
        if (asset.getStatus() == AssetStatus.RETIRED || asset.getStatus() == AssetStatus.LOST) {
            throw new InvalidStatusException(asset.getAssetTag() + " is already " + words(asset.getStatus()));
        }
        Assignment holder = assignments.findFirstByAssetIdAndStatusIn(id, ACTIVE).orElse(null);
        String detail = "Marked as lost";
        if (holder != null) {
            holder.close(AssignmentStatus.LOST, admin, clean(note), now());
            detail += " while with " + holder.getEmployee().getFullname();
        }
        asset.setStatus(AssetStatus.LOST);
        log(asset, EventType.LOST, admin, withNote(detail, note));
        return AssetResponse.of(asset, null);
    }

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssetResponse markFound(String admin, Long id, String note) {
        Asset asset = assets.findByIdForUpdate(id).orElseThrow(() -> assetNotFound(id));
        if (asset.getStatus() != AssetStatus.LOST) {
            throw new InvalidStatusException(asset.getAssetTag() + " is not marked as lost");
        }
        asset.setStatus(AssetStatus.AVAILABLE);
        log(asset, EventType.FOUND, admin, withNote("Found and back in stock", note));
        return AssetResponse.of(asset, null);
    }

    private void requireUnique(Long id, String tag, String serial) {
        if (assets.findByAssetTag(tag).filter(a -> !a.getId().equals(id)).isPresent()) {
            throw new FieldValidationException("assetTag", "Asset tag " + tag + " is already in use");
        }
        if (assets.findBySerialNumber(serial).filter(a -> !a.getId().equals(id)).isPresent()) {
            throw new FieldValidationException("serialNumber", "Serial number " + serial + " is already registered");
        }
    }

    private void validatePurchase(AssetBody body) {
        if (body.purchaseDate() != null && body.purchaseDate().isAfter(today())) {
            throw new FieldValidationException("purchaseDate", "Purchase date cannot be in the future");
        }
    }

    /** "condition good → poor; price 1000 → 900": the fields an edit changes, with the old and new value. */
    private static String changes(Asset a, String tag, String serial, AssetBody b) {
        List<String> out = new ArrayList<>();
        change(out, "tag", a.getAssetTag(), tag);
        change(out, "serial number", a.getSerialNumber(), serial);
        change(out, "name", a.getName(), b.name().trim());
        change(out, "category", words(a.getCategory()), words(b.category()));
        change(out, "brand", a.getBrand(), clean(b.brand()));
        change(out, "model", a.getModel(), clean(b.model()));
        change(out, "purchase date", a.getPurchaseDate(), b.purchaseDate());
        change(out, "price", money(a.getPurchasePrice()), money(b.purchasePrice()));
        change(out, "condition", words(a.getCondition()), words(b.condition()));
        change(out, "notes", a.getNotes(), clean(b.notes()));
        return String.join("; ", out);
    }

    private static void change(List<String> out, String field, Object from, Object to) {
        if (!Objects.equals(from, to)) {
            out.add(field + " " + (from == null ? "(empty)" : from) + " → " + (to == null ? "(empty)" : to));
        }
    }

    private static String money(BigDecimal value) {
        return value == null ? null : value.stripTrailingZeros().toPlainString();
    }

    // ---------- admin: handing over and taking back ----------

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssignmentResponse assign(String admin, Long assetId, AssignBody body) {
        Asset asset = assets.findByIdForUpdate(assetId).orElseThrow(() -> assetNotFound(assetId));
        User employee = lockEmployee(body.employeeUsername());
        requireDueDate(body.dueDate());
        if (asset.getStatus() != AssetStatus.AVAILABLE) {
            Assignment holder = assignments.findFirstByAssetIdAndStatusIn(assetId, ACTIVE).orElse(null);
            throw new InvalidStatusException("Only available assets can be assigned. " + asset.getAssetTag() + " is " + asset.getStatus()
                    + (holder == null ? "" : " to " + holder.getEmployee().getFullname()));
        }
        if (asset.getCondition() == AssetCondition.POOR && !body.poorConfirmed()) {
            throw new ConflictException(asset.getAssetTag() + " is in poor condition. Confirm to assign anyway.");
        }
        requireRoom(employee);
        Assignment saved = assignments.save(new Assignment(asset, employee, admin, body.dueDate(), clean(body.note()), now()));
        asset.setStatus(AssetStatus.ASSIGNED);
        log(asset, EventType.ASSIGNED, admin, withNote("Handed to " + employee.getFullname() + dueText(body.dueDate())
                + (asset.getCondition() == AssetCondition.POOR ? ", in poor condition" : ""), body.note()));
        return view(saved);
    }

    /** Hands a held asset straight to someone else: the old assignment ends as TRANSFERRED and a new one starts. */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssignmentResponse transfer(String admin, Long assignmentId, TransferBody body) {
        Asset asset = lockAssetOf(assignmentId);
        Assignment current = open(assignmentId);
        User employee = lockEmployee(body.employeeUsername());
        requireDueDate(body.dueDate());
        if (employee.getId().equals(current.getEmployee().getId())) {
            throw new FieldValidationException("employeeUsername", employee.getFullname() + " already holds it");
        }
        requireRoom(employee);
        current.close(AssignmentStatus.TRANSFERRED, admin, clean(body.note()), now());
        Assignment saved = assignments.save(new Assignment(asset, employee, admin, body.dueDate(), clean(body.note()), now()));
        asset.setStatus(AssetStatus.ASSIGNED);
        log(asset, EventType.TRANSFERRED, admin, withNote("From " + current.getEmployee().getFullname() + " to " + employee.getFullname()
                + dueText(body.dueDate()), body.note()));
        return view(saved);
    }

    /** Undoes a mistaken hand-over, only while it is recent and no return has been requested. */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssignmentResponse cancel(String admin, Long assignmentId, String note) {
        Asset asset = lockAssetOf(assignmentId);
        Assignment current = open(assignmentId);
        if (current.getStatus() != AssignmentStatus.ASSIGNED) {
            throw new InvalidStatusException("A return has been requested. Check the asset in instead");
        }
        if (!cancellable(current, now())) {
            throw new BusinessRuleException("It was handed over more than " + cancelHours + " hours ago. Check it in instead");
        }
        current.close(AssignmentStatus.CANCELLED, admin, clean(note), now());
        asset.setStatus(AssetStatus.AVAILABLE);
        log(asset, EventType.CANCELLED, admin, withNote("Hand-over to " + current.getEmployee().getFullname() + " cancelled", note));
        return view(current);
    }

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssignmentResponse changeDueDate(String admin, Long assignmentId, LocalDate dueDate) {
        Asset asset = lockAssetOf(assignmentId);
        Assignment current = open(assignmentId);
        requireDueDate(dueDate);
        LocalDate before = current.getDueDate();
        if (!Objects.equals(before, dueDate)) {
            current.changeDueDate(dueDate);
            log(asset, EventType.DUE_DATE_CHANGED, admin, "Due date " + (before == null ? "(none)" : DAY.format(before)) + " → " + DAY.format(dueDate));
        }
        return view(current);
    }

    /** Checks an asset in, whether or not the employee asked first. */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssignmentResponse accept(String admin, Long assignmentId, AcceptBody body) {
        Asset asset = lockAssetOf(assignmentId);
        Assignment assignment = detailed(assignmentId);
        if (!assignment.isActive()) {
            throw new InvalidStatusException(assignment.getStatus() == AssignmentStatus.RETURNED
                    ? "This asset has already been returned"
                    : "This assignment has already ended");
        }
        boolean asked = assignment.getStatus() == AssignmentStatus.RETURN_REQUESTED;
        assignment.accept(admin, body.condition(), clean(body.note()), now());
        asset.setCondition(body.condition());
        asset.setStatus(body.repair() ? AssetStatus.IN_REPAIR : AssetStatus.AVAILABLE);
        log(asset, EventType.CHECKED_IN, admin, withNote("Checked in from " + assignment.getEmployee().getFullname() + " in "
                + words(body.condition()) + " condition" + (asked ? "" : ", without a return request") + (body.repair() ? ", sent to repair" : ""),
                body.note()));
        return view(assignment);
    }

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public List<AssignmentResponse> openAssignments(AssignmentStatus status) {
        return queue(status, false, null, null, null);
    }

    /** Assignments for the admin: every open one, or one status. Return requests first, then the longest waiting. */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public List<AssignmentResponse> openAssignments(AssignmentStatus status, boolean overdue, String search, Integer page, Integer size) {
        return queue(status, overdue, search, page, size);
    }

    private List<AssignmentResponse> queue(AssignmentStatus status, boolean overdue, String search, Integer page, Integer size) {
        Set<AssignmentStatus> wanted = status == null ? ACTIVE : EnumSet.of(status);
        return views(assignments.queueIds(wanted, overdue, today(), Paging.like(squash(search)), Paging.of(page, size)));
    }

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public List<AssignmentResponse> history(Long assetId) {
        return assetHistory(assetId, null, null);
    }

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public List<AssignmentResponse> history(Long assetId, Integer page, Integer size) {
        return assetHistory(assetId, page, size);
    }

    private List<AssignmentResponse> assetHistory(Long assetId, Integer page, Integer size) {
        requireAsset(assetId);
        return views(assignments.historyIds(assetId, Paging.of(page, size)));
    }

    /** The asset's change log, newest first. */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public List<EventResponse> events(Long assetId, Integer page, Integer size) {
        requireAsset(assetId);
        return events.forAsset(assetId, Paging.of(page, size)).stream().map(EventResponse::of).toList();
    }

    // ---------- admin: employees ----------

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public List<EmployeeResponse> employees(String search) {
        return employeeList(null, search, null, null);
    }

    /** view is "active" (default), "leavers" (switched off but still holding something) or "former" (everyone switched off). */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public List<EmployeeResponse> employees(String view, String search, Integer page, Integer size) {
        return employeeList(view, search, page, size);
    }

    private List<EmployeeResponse> employeeList(String view, String search, Integer page, Integer size) {
        String mode = view == null || view.isBlank() ? "ACTIVE" : view.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("ACTIVE", "LEAVERS", "FORMER").contains(mode)) {
            throw new FieldValidationException("view", "View is active, leavers or former");
        }
        List<Long> ids = users.employeeIds(mode, Paging.like(squash(search)), ACTIVE, Paging.of(page, size));
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, User> byId = users.findByIdIn(ids).stream().collect(Collectors.toMap(User::getId, Function.identity()));
        Map<Long, Long> held = assignments.openCounts(ACTIVE, ids).stream()
                .collect(Collectors.toMap(r -> (Long) r[0], r -> (Long) r[1]));
        return ids.stream().map(byId::get)
                .map(u -> new EmployeeResponse(u.getId(), u.getUsername(), u.getFullname(), held.getOrDefault(u.getId(), 0L).intValue(), u.isEnabled()))
                .toList();
    }

    /** Marks someone as having left (no sign-in, no new assets) or as back. What they hold stays recorded until it is checked in. */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public EmployeeResponse setEmployeeActive(Long employeeId, boolean active) {
        User user = users.findByIdForUpdate(employeeId).filter(u -> u.getRole() == Role.EMPLOYEE)
                .orElseThrow(() -> new ResourceNotFoundException("Employee " + employeeId + " not found"));
        user.setEnabled(active);
        return new EmployeeResponse(user.getId(), user.getUsername(), user.getFullname(), (int) assignments.countOpen(employeeId, ACTIVE), active);
    }

    /** Asks for everything an employee holds: each asset gets a return request, to be checked in as it arrives. */
    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public List<AssignmentResponse> collect(String admin, Long employeeId) {
        User employee = users.findById(employeeId).filter(u -> u.getRole() == Role.EMPLOYEE)
                .orElseThrow(() -> new ResourceNotFoundException("Employee " + employeeId + " not found"));
        List<AssignmentResponse> asked = new ArrayList<>();
        // lowest asset id first, so two of these never wait on each other
        for (Long assetId : assignments.openAssetIds(employeeId, ACTIVE)) {
            Asset asset = assets.findByIdForUpdate(assetId).orElseThrow();
            assignments.findFirstByAssetIdAndStatusIn(assetId, ACTIVE)
                    .filter(a -> a.getStatus() == AssignmentStatus.ASSIGNED && a.getEmployee().getId().equals(employeeId))
                    .ifPresent(a -> {
                        a.requestReturn("Asked back by IT", now());
                        asset.setStatus(AssetStatus.RETURN_REQUESTED);
                        log(asset, EventType.RETURN_REQUESTED, admin, "Asked back from " + employee.getFullname());
                        asked.add(view(a));
                    });
        }
        return asked;
    }

    @PreAuthorize("hasRole('ASSET_ADMIN')")
    @Transactional(readOnly = true)
    public AssetDashboard dashboard() {
        Map<String, Long> byStatus = countsByStatus();
        Function<AssetStatus, Long> countOf = s -> byStatus.getOrDefault(s.name(), 0L);
        List<Count> byCategory = assets.countsByCategory(GONE).stream()
                .map(r -> new Count(((AssetCategory) r[0]).name(), (Long) r[1]))
                .sorted(Comparator.comparingLong(Count::count).reversed().thenComparing(Count::key)).toList();
        return new AssetDashboard(byStatus.values().stream().mapToLong(Long::longValue).sum(), countOf.apply(AssetStatus.AVAILABLE),
                countOf.apply(AssetStatus.ASSIGNED) + countOf.apply(AssetStatus.RETURN_REQUESTED), countOf.apply(AssetStatus.RETURN_REQUESTED),
                countOf.apply(AssetStatus.IN_REPAIR), countOf.apply(AssetStatus.RETIRED), assignments.countOverdue(ACTIVE, today()),
                assets.countPoor(GONE), assets.totalValue(GONE), byCategory,
                byStatus.entrySet().stream().sorted(Map.Entry.comparingByKey()).map(e -> new Count(e.getKey(), e.getValue())).toList(),
                assignments.findTop5ByStatusOrderByReturnRequestedAtAsc(AssignmentStatus.RETURN_REQUESTED).stream().map(this::view).toList(),
                countOf.apply(AssetStatus.LOST), users.employeeIds("LEAVERS", null, ACTIVE, Pageable.unpaged()).size());
    }

    // ---------- employees ----------

    /** Assets the employee holds now, including those they have asked to return. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<AssignmentResponse> myAssets(String username) {
        return views(assignments.mineIds(username, ACTIVE, Pageable.unpaged()));
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<AssignmentResponse> myHistory(String username) {
        return views(assignments.mineIds(username, CLOSED, Pageable.unpaged()));
    }

    /** Assets the employee no longer holds, newest first. */
    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(readOnly = true)
    public List<AssignmentResponse> myHistory(String username, Integer page, Integer size) {
        return views(assignments.mineIds(username, CLOSED, Paging.of(page, size)));
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssignmentResponse requestReturn(String username, Long assignmentId, String note) {
        Asset asset = lockOwnAsset(username, assignmentId);
        Assignment assignment = detailed(assignmentId);
        if (assignment.getStatus() != AssignmentStatus.ASSIGNED) {
            throw new InvalidStatusException(switch (assignment.getStatus()) {
                case RETURNED -> "You have already returned this asset";
                case RETURN_REQUESTED -> "A return has already been requested for this asset";
                default -> "You no longer hold this asset";
            });
        }
        assignment.requestReturn(clean(note), now());
        asset.setStatus(AssetStatus.RETURN_REQUESTED);
        log(asset, EventType.RETURN_REQUESTED, username, withNote("Return requested", note));
        return view(assignment);
    }

    @PreAuthorize("hasRole('EMPLOYEE')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AssignmentResponse withdrawReturn(String username, Long assignmentId) {
        Asset asset = lockOwnAsset(username, assignmentId);
        Assignment assignment = detailed(assignmentId);
        if (assignment.getStatus() != AssignmentStatus.RETURN_REQUESTED) {
            throw new InvalidStatusException("There is no return request to withdraw");
        }
        assignment.withdrawReturn();
        asset.setStatus(AssetStatus.ASSIGNED);
        log(asset, EventType.RETURN_WITHDRAWN, username, "Return request withdrawn");
        return view(assignment);
    }

    // ---------- helpers ----------

    private Asset lockOwnAsset(String username, Long assignmentId) {
        AssignmentRepository.Peek peek = assignments.peek(assignmentId).orElseThrow(() -> notFound(assignmentId));
        if (!peek.getEmployeeUsername().equals(username)) {
            throw new ForbiddenActionException("You can only return assets that are assigned to you");
        }
        return assets.findByIdForUpdate(peek.getAssetId()).orElseThrow();
    }

    private Asset lockAssetOf(Long assignmentId) {
        AssignmentRepository.Peek peek = assignments.peek(assignmentId).orElseThrow(() -> notFound(assignmentId));
        return assets.findByIdForUpdate(peek.getAssetId()).orElseThrow();
    }

    private User lockEmployee(String username) {
        String name = username.trim();
        User employee = users.findByUsernameForUpdate(name)
                .orElseThrow(() -> new FieldValidationException("employeeUsername", "There is no employee called " + name));
        if (employee.getRole() != Role.EMPLOYEE || !employee.isEnabled()) {
            throw new FieldValidationException("employeeUsername", "Assets can only be assigned to active employees");
        }
        return employee;
    }

    private void requireRoom(User employee) {
        if (assignments.countByEmployeeAndStatusIn(employee, ACTIVE) >= MAX_ASSETS_PER_EMPLOYEE) {
            throw new BusinessRuleException(employee.getFullname() + " already holds " + MAX_ASSETS_PER_EMPLOYEE + " assets, the most one person can have");
        }
    }

    private void requireDueDate(LocalDate due) {
        if (due == null) {
            return;
        }
        if (!due.isAfter(today())) {
            throw new FieldValidationException("dueDate", "Due date must be after today");
        }
        if (due.isAfter(today().plusDays(maxLoanDays))) {
            throw new FieldValidationException("dueDate", "A loan can be at most " + maxLoanDays + " days");
        }
    }

    private void requireAsset(Long id) {
        if (!assets.existsById(id)) {
            throw assetNotFound(id);
        }
    }

    private Assignment open(Long assignmentId) {
        Assignment a = detailed(assignmentId);
        if (!a.isActive()) {
            throw new InvalidStatusException("This assignment has already ended");
        }
        return a;
    }

    private boolean cancellable(Assignment a, LocalDateTime now) {
        return now.isBefore(a.getAssignedAt().plusHours(cancelHours));
    }

    private AssignmentResponse view(Assignment a) {
        return AssignmentResponse.of(a, today(), cancellable(a, now()));
    }

    /** The rows for these ids, in the same order. */
    private List<AssignmentResponse> views(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Assignment> byId = assignments.findByIdIn(ids).stream().collect(Collectors.toMap(Assignment::getId, Function.identity()));
        return ids.stream().map(id -> view(byId.get(id))).toList();
    }

    private AssetResponse view(Asset a) {
        return AssetResponse.of(a, assignments.findFirstByAssetIdAndStatusIn(a.getId(), ACTIVE).orElse(null));
    }

    private Map<String, Long> countsByStatus() {
        return assets.countsByStatus().stream().collect(Collectors.toMap(r -> ((AssetStatus) r[0]).name(), r -> (Long) r[1]));
    }

    private void log(Asset asset, EventType type, String actor, String detail) {
        events.save(new AssetEvent(asset, type, actor, detail, now()));
    }

    private static String signedIn() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? "system" : auth.getName();
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    private LocalDate today() {
        return LocalDate.now(clock);
    }

    private Assignment detailed(Long id) {
        return assignments.findDetailedById(id).orElseThrow(() -> notFound(id));
    }

    private static ResourceNotFoundException assetNotFound(Long id) {
        return new ResourceNotFoundException("Asset " + id + " not found");
    }

    private static ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Assignment " + id + " not found");
    }

    private static String dueText(LocalDate due) {
        return due == null ? "" : ", due " + DAY.format(due);
    }

    private static String withNote(String detail, String note) {
        String n = clean(note);
        return n == null ? detail : detail + ": " + n;
    }

    /** RETURN_REQUESTED reads as "return requested". */
    private static String words(Enum<?> value) {
        return value.name().toLowerCase(Locale.ROOT).replace('_', ' ');
    }

    /** Lower-case without spaces and dashes, so "lt 1001" finds "LT-1001". */
    private static String squash(String text) {
        return text == null ? "" : text.toLowerCase(Locale.ROOT).replace(" ", "").replace("-", "");
    }

    private static String clean(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }
}
