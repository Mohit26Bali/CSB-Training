package com.hackathon.appointment.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.hackathon.appointment.dto.AppointmentRequest;
import com.hackathon.appointment.dto.AppointmentResponse;
import com.hackathon.appointment.dto.BulkSlotBody;
import com.hackathon.appointment.dto.DayCount;
import com.hackathon.appointment.dto.ProfileBody;
import com.hackathon.appointment.dto.ProviderDashboard;
import com.hackathon.appointment.dto.ProviderResponse;
import com.hackathon.appointment.dto.SlotBody;
import com.hackathon.appointment.dto.SlotResponse;
import com.hackathon.appointment.entity.Appointment;
import com.hackathon.appointment.entity.AppointmentStatus;
import com.hackathon.appointment.entity.Provider;
import com.hackathon.appointment.repo.BlockedDayRepository;
import com.hackathon.appointment.entity.Slot;
import com.hackathon.appointment.entity.User;
import com.hackathon.appointment.exception.BusinessRuleException;
import com.hackathon.appointment.exception.ConflictException;
import com.hackathon.appointment.exception.FieldValidationException;
import com.hackathon.appointment.exception.ForbiddenActionException;
import com.hackathon.appointment.exception.InvalidStatusException;
import com.hackathon.appointment.exception.ResourceNotFoundException;
import com.hackathon.appointment.repo.AppointmentRepository;
import com.hackathon.appointment.repo.ProviderRepository;
import com.hackathon.appointment.repo.SlotRepository;
import com.hackathon.appointment.repo.UserRepository;

/**
 * Providers, their slots and the appointments customers make. Every change to a slot's appointment first takes that slot's row lock
 * (under READ_COMMITTED, and before the appointment is loaded), so a slot can never be double-booked; creating slots locks the provider row
 * so two requests cannot create overlapping slots; booking also locks the customer row so they cannot hold two appointments at once.
 * "Now" is read on the practice's clock (app.timezone), and the lists and the provider dashboard are computed in SQL, a page at a time.
 */
@Service
public class AppointmentService {

    static final int MAX_DAYS_AHEAD = 60;
    static final int MAX_BULK = 24;
    static final Set<AppointmentStatus> LIVE = EnumSet.of(AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED);
    /** The appointments that occupy their slot: the live ones, and past ones that were recorded as attended or not. */
    private static final Set<AppointmentStatus> HOLDING = EnumSet.of(AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED,
            AppointmentStatus.COMPLETED, AppointmentStatus.NO_SHOW);

    private final ProviderRepository providers;
    private final SlotRepository slots;
    private final AppointmentRepository appointments;
    private final UserRepository users;
    private final Clock clock;

    /** The result of booking: the appointment, and whether this call created it (false when the customer already held that slot). */
    public record Booking(AppointmentResponse appointment, boolean created) {
    }

    static final int DEFAULT_PAGE_SIZE = 20;
    static final int MAX_PAGE_SIZE = 100;

    private final BlockedDayRepository blockedDays;
    private final NoticeService notices;
    private final BookingRules rules;

    public AppointmentService(ProviderRepository providers, SlotRepository slots, AppointmentRepository appointments, UserRepository users, Clock clock,
                              BlockedDayRepository blockedDays, NoticeService notices, BookingRules rules) {
        this.blockedDays = blockedDays;
        this.notices = notices;
        this.rules = rules;
        this.clock = clock;
        this.providers = providers;
        this.slots = slots;
        this.appointments = appointments;
        this.users = users;
    }

    // ---------- everyone signed in: providers and their free slots ----------

    /** Providers (optionally filtered by text) with the number of free slots in the next 14 days and the first free time. */
    @Transactional(readOnly = true)
    public List<ProviderResponse> providers(String search) {
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDateTime to = now.plusDays(14);
        Set<Long> taken = appointments.findLiveBetween(LIVE, now, to).stream().map(a -> a.getSlot().getId()).collect(Collectors.toSet());
        Map<Long, List<Slot>> free = slots.findOpenBetween(rules.earliestStart(now), to).stream().filter(s -> !taken.contains(s.getId()))
                .collect(Collectors.groupingBy(s -> s.getProvider().getId()));
        String q = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        return providers.findAllByOrderByIdAsc().stream()
                .filter(p -> p.getUser().isEnabled())
                .filter(p -> q.isEmpty() || Stream.of(p.getUser().getFullname(), p.getTitle(), p.getLocation(), p.getDescription())
                        .anyMatch(s -> s != null && s.toLowerCase(Locale.ROOT).contains(q)))
                .map(p -> {
                    List<Slot> open = free.getOrDefault(p.getId(), List.of());
                    return ProviderResponse.of(p, open.size(), open.stream().map(Slot::getStartTime).min(Comparator.naturalOrder()).orElse(null));
                }).toList();
    }

    /** One provider's upcoming slots, each marked AVAILABLE or taken. Who took a slot is not shown. */
    @Transactional(readOnly = true)
    public List<SlotResponse> providerSlots(Long providerId, LocalDate from, Integer days) {
        Provider provider = providers.findWithUserById(providerId).filter(p -> p.getUser().isEnabled())
                .orElseThrow(() -> new ResourceNotFoundException("Provider " + providerId + " not found"));
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate start = from == null || from.isBefore(now.toLocalDate()) ? now.toLocalDate() : from;
        LocalDateTime earliest = rules.earliestStart(now);
        LocalDateTime lower = start.atStartOfDay().isAfter(earliest) ? start.atStartOfDay() : earliest;
        return slotsWithAppointments(provider, lower, start.plusDays(range(days)).atStartOfDay(), false);
    }

    private static int range(Integer days) {
        int count = days == null ? 7 : days;
        if (count < 1 || count > 31) {
            throw new FieldValidationException("days", "Ask for between 1 and 31 days");
        }
        return count;
    }

    private List<SlotResponse> slotsWithAppointments(Provider provider, LocalDateTime from, LocalDateTime to, boolean forProvider) {
        Map<Long, Appointment> live = appointments.findForProviderBetween(provider, from, to).stream().filter(a -> HOLDING.contains(a.getStatus()))
                .collect(Collectors.toMap(a -> a.getSlot().getId(), a -> a, (a, b) -> a));
        return slots.findOpenFor(provider, from, to).stream().map(s -> SlotResponse.of(s, live.get(s.getId()), forProvider)).toList();
    }

    // ---------- customers ----------

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)   // needed here too: a call from the overload below does not pass through the proxy
    public AppointmentResponse book(String username, AppointmentRequest request) {
        return bookOrFind(username, request).appointment();
    }

    /**
     * Books a slot. If the customer already holds a live appointment on that slot (a double click, a retry after a slow network) the
     * existing appointment is returned instead of an error, so a request that succeeded is never reported as having failed.
     */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Booking bookOrFind(String username, AppointmentRequest request) {
        Slot slot = slots.findByIdForUpdate(request.slotId()).orElseThrow(() -> new ResourceNotFoundException("Slot " + request.slotId() + " not found"));
        User customer = users.findByUsernameForUpdate(username).orElseThrow(() -> new ResourceNotFoundException("User " + username + " not found"));
        LocalDateTime now = LocalDateTime.now(clock);
        Optional<Appointment> existing = appointments.findFirstBySlotAndStatusIn(slot, LIVE);
        if (existing.isPresent() && expired(existing.get(), now)) {
            expire(existing.get());
            existing = Optional.empty();
        }
        if (existing.isPresent() && existing.get().getCustomer().getId().equals(customer.getId())) {
            return new Booking(AppointmentResponse.of(existing.get(), now), false);
        }
        requireBookable(slot, now);
        if (existing.isPresent()) {
            throw new ConflictException("This slot has just been taken. Please choose another one");
        }
        if (appointments.countOwnOverlapping(customer, LIVE, slot.getStartTime(), slot.getEndTime()) > 0) {
            throw new ConflictException("You already have an appointment at that time");
        }
        if (appointments.countUpcoming(customer, LIVE, now, null) >= rules.maxUpcoming()) {
            throw new ConflictException("You already have " + rules.maxUpcoming() + " upcoming appointments. Cancel one, or wait until one has passed");
        }
        if (appointments.countUpcoming(customer, LIVE, now, slot.getProvider().getId()) >= rules.maxPerProvider()) {
            throw new ConflictException("You already have " + rules.maxPerProvider() + " upcoming appointments with "
                    + slot.getProvider().getUser().getFullname());
        }
        Appointment made = new Appointment(slot, customer, clean(request.reason()), now);
        made.setExpiresAt(rules.expiresAt(now, slot.getStartTime()));
        Appointment saved = appointments.save(made);
        notices.tell(slot.getProvider().getUser(), saved, customer.getFullname() + " asked for " + NoticeService.when(slot.getStartTime()));
        return new Booking(AppointmentResponse.of(saved, now), true);
    }

    /** Own appointments. scope: upcoming (live and not over), previous (everything else) or all. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(readOnly = true)
    public List<AppointmentResponse> mine(String username, String scope) {
        return mine(username, scope, null, null);
    }

    /** Same, one page at a time for upcoming or previous (page from 0, size 1 to 100). "all" is not paged. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(readOnly = true)
    public List<AppointmentResponse> mine(String username, String scope, Integer page, Integer size) {
        String wanted = scope == null || scope.isBlank() ? "all" : scope.toLowerCase(Locale.ROOT);
        if (!Set.of("all", "upcoming", "previous").contains(wanted)) {
            throw new FieldValidationException("scope", "Scope must be upcoming, previous or all");
        }
        Pageable pageable = pageable(page, size);
        if (wanted.equals("all") && pageable.isPaged()) {
            throw new FieldValidationException("scope", "Paging needs a scope of upcoming or previous");
        }
        LocalDateTime now = LocalDateTime.now(clock);
        User me = user(username);
        List<Long> ids = switch (wanted) {
            case "upcoming" -> appointments.upcomingIds(me, LIVE, now, pageable);
            case "previous" -> appointments.previousIds(me, LIVE, now, pageable);
            default -> {
                List<Long> both = new ArrayList<>(appointments.upcomingIds(me, LIVE, now, Pageable.unpaged()));
                both.addAll(appointments.previousIds(me, LIVE, now, Pageable.unpaged()));
                yield both;
            }
        };
        return load(ids, now);
    }

    private List<AppointmentResponse> load(List<Long> ids, LocalDateTime now) {
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Appointment> byId = appointments.findByIdIn(ids).stream().collect(Collectors.toMap(Appointment::getId, Function.identity()));
        return ids.stream().map(byId::get).filter(Objects::nonNull).map(a -> AppointmentResponse.of(a, now)).toList();
    }

    private static Pageable pageable(Integer page, Integer size) {
        if (page == null && size == null) {
            return Pageable.unpaged();
        }
        int p = page == null ? 0 : page;
        int n = size == null ? DEFAULT_PAGE_SIZE : size;
        if (p < 0) {
            throw new FieldValidationException("page", "Page must be 0 or more");
        }
        if (n < 1 || n > MAX_PAGE_SIZE) {
            throw new FieldValidationException("size", "Size must be between 1 and " + MAX_PAGE_SIZE);
        }
        return PageRequest.of(p, n);
    }

    /** "%text%" in lower case; the characters that mean something to LIKE are treated as spaces. */
    private static String likePattern(String search) {
        String q = search == null ? "" : search.toLowerCase(Locale.ROOT).replace('%', ' ').replace('_', ' ').trim();
        return "%" + q + "%";
    }

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AppointmentResponse cancelOwn(String username, Long id, String reason) {
        AppointmentRepository.Peek peek = appointments.peek(id).orElseThrow(() -> notFound(id));
        if (!peek.getCustomerUsername().equals(username)) {
            throw new ForbiddenActionException("You can only cancel your own appointments");
        }
        slots.findByIdForUpdate(peek.getSlotId());
        Appointment appointment = detailed(id);
        requireLive(appointment, "cancelled");
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDateTime start = appointment.getSlot().getStartTime();
        if (!start.isAfter(now)) {
            throw new BusinessRuleException("That appointment has already started");
        }
        boolean late = !start.isAfter(now.plusHours(appointment.getSlot().getProvider().getNoticeHours()));
        appointment.cancel(username, clean(reason), now);
        if (late) {
            appointment.markLate();
        }
        notices.tell(appointment.getSlot().getProvider().getUser(), appointment, appointment.getCustomer().getFullname() + " cancelled "
                + NoticeService.when(start) + (late ? " (late notice)" : ""));
        return AppointmentResponse.of(appointment, now);
    }

    // ---------- providers: slots ----------

    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(readOnly = true)
    public List<SlotResponse> mySlots(String username, LocalDate from, Integer days) {
        return slotsOf(providerOf(username), from, days, true);
    }

    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SlotResponse createSlot(String username, SlotBody body) {
        return create(lockProvider(username), body);
    }

    /** Cuts the window from fromTime to toTime into consecutive slots of the given length (at most 24). All or nothing. */
    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public List<SlotResponse> createBulk(String username, BulkSlotBody body) {
        return createMany(lockProvider(username), body);
    }

    // The administrator manages any provider's slots, but is never shown who booked them or why.

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public List<SlotResponse> slotsForAdmin(Long providerId, LocalDate from, Integer days) {
        return slotsOf(providerById(providerId), from, days, false);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SlotResponse createSlotForAdmin(Long providerId, SlotBody body) {
        return create(lockProvider(providerById(providerId).getUser().getUsername()), body);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public List<SlotResponse> createBulkForAdmin(Long providerId, BulkSlotBody body) {
        return createMany(lockProvider(providerById(providerId).getUser().getUsername()), body);
    }

    private List<SlotResponse> slotsOf(Provider provider, LocalDate from, Integer days, boolean withCustomers) {
        LocalDate start = from == null ? LocalDate.now(clock) : from;
        return slotsWithAppointments(provider, start.atStartOfDay(), start.plusDays(range(days)).atStartOfDay(), withCustomers);
    }

    private SlotResponse create(Provider provider, SlotBody body) {
        Slot slot = newSlot(provider, LocalDateTime.of(body.date(), body.startTime()), body.minutes());
        return SlotResponse.of(slots.save(slot), null, true);
    }

    private List<SlotResponse> createMany(Provider provider, BulkSlotBody body) {
        if (!body.toTime().isAfter(body.fromTime())) {
            throw new FieldValidationException("toTime", "End time must be after the start time");
        }
        long window = java.time.Duration.between(body.fromTime(), body.toTime()).toMinutes();
        int count = (int) (window / body.minutes());
        if (count == 0) {
            throw new FieldValidationException("minutes", "The time window is shorter than one slot");
        }
        if (count > MAX_BULK) {
            throw new FieldValidationException("minutes", "That would make " + count + " slots. Create at most " + MAX_BULK + " at once");
        }
        LocalDateTime first = LocalDateTime.of(body.date(), body.fromTime());
        List<Slot> created = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            created.add(newSlot(provider, first.plusMinutes((long) i * body.minutes()), body.minutes()));
        }
        return slots.saveAll(created).stream().map(s -> SlotResponse.of(s, null, true)).toList();
    }

    private Provider providerById(Long id) {
        return providers.findWithUserById(id).orElseThrow(() -> new ResourceNotFoundException("Provider " + id + " not found"));
    }

    private Slot newSlot(Provider provider, LocalDateTime start, int minutes) {
        LocalDateTime now = LocalDateTime.now(clock);
        if (!start.isAfter(now)) {
            throw new FieldValidationException("date", "Slots can only be created for a time in the future");
        }
        if (start.toLocalDate().isAfter(now.toLocalDate().plusDays(MAX_DAYS_AHEAD))) {
            throw new FieldValidationException("date", "Slots can be created up to " + MAX_DAYS_AHEAD + " days ahead");
        }
        LocalDateTime end = start.plusMinutes(minutes);
        if (!end.toLocalDate().equals(start.toLocalDate()) && !end.toLocalTime().equals(LocalTime.MIDNIGHT)) {
            throw new FieldValidationException("minutes", "A slot must end on the same day it starts");
        }
        if (blockedDays.existsByProviderAndDate(provider, start.toLocalDate())) {
            throw new ConflictException(start.toLocalDate() + " is blocked. Unblock the day first");
        }
        if (slots.countOverlapping(provider, start, end) > 0) {
            throw new ConflictException("You already have a slot that overlaps " + start.toLocalTime() + " to " + end.toLocalTime() + " on " + start.toLocalDate());
        }
        return new Slot(provider, start, end);
    }

    /** Withdraws a slot. A slot that holds a pending or confirmed appointment must have it cancelled first. */
    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void closeSlot(String username, Long id) {
        Slot slot = slots.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Slot " + id + " not found"));
        if (!slot.getProvider().getUser().getUsername().equals(username)) {
            throw new ForbiddenActionException("You can only withdraw your own slots");
        }
        withdraw(slot);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void closeSlotForAdmin(Long providerId, Long id) {
        Slot slot = slots.findByIdForUpdate(id).filter(x -> x.getProvider().getId().equals(providerId))
                .orElseThrow(() -> new ResourceNotFoundException("Slot " + id + " not found"));
        withdraw(slot);
    }

    private void withdraw(Slot slot) {
        if (slot.isClosed()) {
            throw new InvalidStatusException("This slot has already been withdrawn");
        }
        if (appointments.existsBySlotAndStatusIn(slot, LIVE)) {
            throw new ConflictException("This slot has an appointment. Cancel the appointment first");
        }
        slot.close();
    }

    // ---------- providers: appointments ----------

    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(readOnly = true)
    public List<AppointmentResponse> appointments(String username, AppointmentStatus status, LocalDate date, String search) {
        return appointments(username, status, date, search, null, null);
    }

    /** The provider's appointments, pending first then by time. Filtering and paging happen in SQL; without page and size, every match. */
    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(readOnly = true)
    public List<AppointmentResponse> appointments(String username, AppointmentStatus status, LocalDate date, String search, Integer page, Integer size) {
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDateTime from = date == null ? LocalDateTime.of(2000, 1, 1, 0, 0) : date.atStartOfDay();
        LocalDateTime to = date == null ? LocalDateTime.of(2100, 1, 1, 0, 0) : date.plusDays(1).atStartOfDay();
        Set<AppointmentStatus> statuses = status == null ? EnumSet.allOf(AppointmentStatus.class) : EnumSet.of(status);
        List<Long> ids = appointments.providerAppointmentIds(providerOf(username), statuses, AppointmentStatus.PENDING, from, to, likePattern(search), pageable(page, size));
        return load(ids, now);
    }

    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AppointmentResponse confirm(String username, Long id) {
        lockOwned(username, id);
        Appointment appointment = detailed(id);
        if (appointment.getStatus() != AppointmentStatus.PENDING) {
            throw new InvalidStatusException("Only a pending appointment can be confirmed (this one is " + appointment.getStatus() + ")");
        }
        LocalDateTime now = LocalDateTime.now(clock);
        if (appointment.isAwaitingCustomer()) {
            throw new InvalidStatusException("You proposed this time. It is waiting for the customer to agree");
        }
        requireInTime(appointment, now);
        appointment.confirm(username, now);
        notices.tell(appointment.getCustomer(), appointment, appointment.getSlot().getProvider().getUser().getFullname() + " confirmed "
                + NoticeService.when(appointment.getSlot().getStartTime()));
        return AppointmentResponse.of(appointment, now);
    }

    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AppointmentResponse cancelAsProvider(String username, Long id, String reason) {
        String why = clean(reason);
        if (why == null) {
            throw new FieldValidationException("reason", "Give the customer a reason for the cancellation");
        }
        lockOwned(username, id);
        Appointment appointment = detailed(id);
        requireLive(appointment, "cancelled");
        LocalDateTime now = LocalDateTime.now(clock);
        if (appointment.getSlot().getEndTime().isBefore(now)) {
            throw new BusinessRuleException("A past appointment cannot be cancelled");
        }
        appointment.cancel(username, why, now);
        notices.tell(appointment.getCustomer(), appointment, appointment.getSlot().getProvider().getUser().getFullname() + " cancelled "
                + NoticeService.when(appointment.getSlot().getStartTime()) + ": " + why);
        return AppointmentResponse.of(appointment, now);
    }

    /** Checks the appointment belongs to the provider's slot, then locks that slot. */
    private void lockOwned(String username, Long id) {
        AppointmentRepository.Peek peek = appointments.peek(id).orElseThrow(() -> notFound(id));
        if (!peek.getProviderUsername().equals(username)) {
            throw new ForbiddenActionException("This appointment is not on your calendar");
        }
        slots.findByIdForUpdate(peek.getSlotId());
    }

    // ---------- moving an appointment, agreeing to a new time, and what happened ----------

    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AppointmentResponse rescheduleOwn(String username, Long id, Long slotId) {
        AppointmentRepository.Peek peek = appointments.peek(id).orElseThrow(() -> notFound(id));
        if (!peek.getCustomerUsername().equals(username)) {
            throw new ForbiddenActionException("You can only move your own appointments");
        }
        return move(id, peek.getSlotId(), slotId, false);
    }

    /** The new time waits for the customer's agreement. */
    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AppointmentResponse rescheduleAsProvider(String username, Long id, Long slotId) {
        AppointmentRepository.Peek peek = appointments.peek(id).orElseThrow(() -> notFound(id));
        if (!peek.getProviderUsername().equals(username)) {
            throw new ForbiddenActionException("This appointment is not on your calendar");
        }
        return move(id, peek.getSlotId(), slotId, true);
    }

    /** Both slots are locked, lowest id first so two moves cannot deadlock, and then the customer, as in booking. */
    private AppointmentResponse move(Long id, Long fromId, Long toId, boolean byProvider) {
        if (fromId.equals(toId)) {
            throw new FieldValidationException("slotId", "That is the time it already has");
        }
        Slot first = lockSlot(Math.min(fromId, toId));
        Slot second = lockSlot(Math.max(fromId, toId));
        Slot target = first.getId().equals(toId) ? first : second;
        Appointment appointment = detailed(id);
        LocalDateTime now = LocalDateTime.now(clock);
        User customer = users.findByUsernameForUpdate(appointment.getCustomer().getUsername()).orElseThrow();
        requireLive(appointment, "moved");
        Provider provider = appointment.getSlot().getProvider();
        LocalDateTime was = appointment.getSlot().getStartTime();
        if (!was.isAfter(now.plusHours(provider.getNoticeHours()))) {
            throw new BusinessRuleException("It is too late to move this appointment: that is possible up to " + provider.getNoticeHours()
                    + " hours before it starts");
        }
        if (!target.getProvider().getId().equals(provider.getId())) {
            throw new FieldValidationException("slotId", "Choose a time with the same provider");
        }
        requireBookable(target, now);
        Optional<Appointment> holder = appointments.findFirstBySlotAndStatusIn(target, LIVE);
        if (holder.isPresent() && expired(holder.get(), now)) {
            expire(holder.get());
        } else if (holder.isPresent()) {
            throw new ConflictException("That time has just been taken. Please choose another one");
        }
        if (appointments.countOtherOverlapping(customer, id, LIVE, target.getStartTime(), target.getEndTime()) > 0) {
            throw new ConflictException((byProvider ? "The customer has" : "You already have") + " another appointment at that time");
        }
        appointment.reschedule(target, byProvider, rules.expiresAt(now, target.getStartTime()));
        String change = NoticeService.when(was) + " to " + NoticeService.when(target.getStartTime());
        if (byProvider) {
            notices.tell(customer, appointment, provider.getUser().getFullname() + " proposes moving " + change + ". Please accept or cancel");
        } else {
            notices.tell(provider.getUser(), appointment, customer.getFullname() + " asks to move " + change);
        }
        return AppointmentResponse.of(appointment, now);
    }

    private Slot lockSlot(Long id) {
        return slots.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Slot " + id + " not found"));
    }

    /** The customer agrees to the time their provider proposed. */
    @PreAuthorize("hasRole('CUSTOMER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AppointmentResponse accept(String username, Long id) {
        AppointmentRepository.Peek peek = appointments.peek(id).orElseThrow(() -> notFound(id));
        if (!peek.getCustomerUsername().equals(username)) {
            throw new ForbiddenActionException("You can only answer for your own appointments");
        }
        lockSlot(peek.getSlotId());
        Appointment appointment = detailed(id);
        if (appointment.getStatus() != AppointmentStatus.PENDING || !appointment.isAwaitingCustomer()) {
            throw new InvalidStatusException("There is no new time waiting for your answer");
        }
        LocalDateTime now = LocalDateTime.now(clock);
        requireInTime(appointment, now);
        appointment.confirm(username, now);
        notices.tell(appointment.getSlot().getProvider().getUser(), appointment, appointment.getCustomer().getFullname() + " accepted "
                + NoticeService.when(appointment.getSlot().getStartTime()));
        return AppointmentResponse.of(appointment, now);
    }

    /** Whether the customer came. Can be corrected between the two. */
    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AppointmentResponse recordOutcome(String username, Long id, String outcome) {
        AppointmentStatus result = switch (outcome.trim().toUpperCase(Locale.ROOT)) {
            case "COMPLETED" -> AppointmentStatus.COMPLETED;
            case "NO_SHOW" -> AppointmentStatus.NO_SHOW;
            default -> throw new FieldValidationException("outcome", "Choose completed or no-show");
        };
        lockOwned(username, id);
        Appointment appointment = detailed(id);
        if (!HOLDING.contains(appointment.getStatus()) || appointment.getStatus() == AppointmentStatus.PENDING) {
            throw new InvalidStatusException("Only a confirmed appointment can be recorded (this one is " + appointment.getStatus() + ")");
        }
        LocalDateTime now = LocalDateTime.now(clock);
        if (appointment.getSlot().getStartTime().isAfter(now)) {
            throw new BusinessRuleException("That appointment has not started yet");
        }
        appointment.recordOutcome(result);
        return AppointmentResponse.of(appointment, now);
    }

    private void requireBookable(Slot slot, LocalDateTime now) {
        if (slot.isClosed() || !slot.getProvider().getUser().isEnabled()) {
            throw new BusinessRuleException("This slot is no longer offered");
        }
        if (!slot.getStartTime().isAfter(now)) {
            throw new FieldValidationException("slotId", "That time has already passed. Choose a later slot");
        }
        if (slot.getStartTime().isBefore(rules.earliestStart(now))) {
            throw new FieldValidationException("slotId", "Book at least " + rules.minLeadMinutes() + " minutes ahead. Choose a later slot");
        }
    }

    /** A request that ran out of time cannot be agreed to, even if the sweep has not reached it yet. */
    private void requireInTime(Appointment appointment, LocalDateTime now) {
        if (!appointment.getSlot().getStartTime().isAfter(now)) {
            throw new BusinessRuleException("That appointment time has already passed");
        }
        if (expired(appointment, now)) {
            throw new BusinessRuleException("This request has expired");
        }
    }

    private static boolean expired(Appointment a, LocalDateTime now) {
        return a.getStatus() == AppointmentStatus.PENDING && a.getExpiresAt() != null && !a.getExpiresAt().isAfter(now);
    }

    private void expire(Appointment a) {
        a.expire();
        notices.tell(a.getCustomer(), a, "Your request for " + NoticeService.when(a.getSlot().getStartTime()) + " with "
                + a.getSlot().getProvider().getUser().getFullname() + " was not answered in time and has expired");
    }

    /** One expired request, under its slot's lock. Used by the sweep; does nothing if it was answered meanwhile. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public boolean expireIfDue(Long id) {
        AppointmentRepository.Peek peek = appointments.peek(id).orElse(null);
        if (peek == null) {
            return false;
        }
        lockSlot(peek.getSlotId());
        Appointment appointment = detailed(id);
        if (!expired(appointment, LocalDateTime.now(clock))) {
            return false;
        }
        expire(appointment);
        return true;
    }

    // ---------- providers: profile and dashboard ----------

    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional
    public ProviderResponse profile(String username) {
        return ProviderResponse.of(providerOf(username), 0, null);
    }

    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional
    public ProviderResponse updateProfile(String username, ProfileBody body) {
        Provider provider = providerOf(username);
        provider.update(body.title().trim(), clean(body.description()), clean(body.location()));
        if (body.noticeHours() != null) {
            provider.setNoticeHours(body.noticeHours());
        }
        return ProviderResponse.of(provider, 0, null);
    }

    @PreAuthorize("hasRole('SERVICE_PROVIDER')")
    @Transactional(readOnly = true)
    public ProviderDashboard dashboard(String username) {
        Provider provider = providerOf(username);
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        LocalDateTime weekEnd = today.plusDays(7).atStartOfDay();
        // the next seven days only: bounded however many appointments the provider has ever had
        Set<Long> taken = appointments.findForProviderBetween(provider, today.atStartOfDay(), weekEnd).stream()
                .filter(a -> HOLDING.contains(a.getStatus())).map(a -> a.getSlot().getId()).collect(Collectors.toSet());
        List<Slot> week = slots.findOpenFor(provider, today.atStartOfDay(), weekEnd);
        List<DayCount> days = IntStream.range(0, 7).mapToObj(i -> {
            LocalDate d = today.plusDays(i);
            List<Slot> onDay = week.stream().filter(s -> s.getStartTime().toLocalDate().equals(d)).toList();
            return new DayCount(d, onDay.size(), (int) onDay.stream().filter(s -> taken.contains(s.getId())).count());
        }).toList();
        int total = week.size();
        int booked = days.stream().mapToInt(DayCount::booked).sum();
        return new ProviderDashboard(
                appointments.countLive(provider, LIVE, today.atStartOfDay(), today.plusDays(1).atStartOfDay()),
                appointments.countAhead(provider, AppointmentStatus.PENDING, now),
                appointments.countAhead(provider, AppointmentStatus.CONFIRMED, now),
                (int) week.stream().filter(s -> s.getStartTime().isAfter(now) && !taken.contains(s.getId())).count(),
                booked, total == 0 ? 0 : Math.round(booked * 100f / total), days,
                appointments.nextLive(provider, LIVE, now, PageRequest.of(0, 5)).stream().map(a -> AppointmentResponse.of(a, now)).toList());
    }

    // ---------- helpers ----------

    private Provider providerOf(String username) {
        return providers.findByUsername(username).orElseGet(() -> createProfile(username));
    }

    private Provider lockProvider(String username) {
        providerOf(username);
        return providers.findByUsernameForUpdate(username).orElseThrow();
    }

    private Provider createProfile(String username) {
        return providers.save(new Provider(user(username), "Service provider", null, null));
    }

    private User user(String username) {
        return users.findByUsername(username).orElseThrow(() -> new ResourceNotFoundException("User " + username + " not found"));
    }

    private Appointment detailed(Long id) {
        return appointments.findDetailedById(id).orElseThrow(() -> notFound(id));
    }

    private static ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Appointment " + id + " not found");
    }

    private static void requireLive(Appointment appointment, String verb) {
        if (!LIVE.contains(appointment.getStatus())) {
            throw new InvalidStatusException("This appointment is already " + appointment.getStatus() + " and cannot be " + verb);
        }
    }

    private static String clean(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }
}
