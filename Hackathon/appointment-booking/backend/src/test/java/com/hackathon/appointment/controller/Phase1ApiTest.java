package com.hackathon.appointment.controller;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import com.hackathon.appointment.entity.Provider;
import com.hackathon.appointment.entity.Role;
import com.hackathon.appointment.entity.Slot;
import com.hackathon.appointment.entity.User;
import com.hackathon.appointment.repo.AppointmentRepository;
import com.hackathon.appointment.repo.ProviderRepository;
import com.hackathon.appointment.repo.SlotRepository;
import com.hackathon.appointment.repo.UserRepository;
import com.hackathon.appointment.security.JwtService;
import com.hackathon.appointment.security.RequestIdFilter;

/** Phase 1 over HTTP: a retried booking, the cancel endpoint with a body, paging, the health check and request ids, and login throttling. */
@SpringBootTest
@ActiveProfiles("test")
class Phase1ApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired ProviderRepository providers;
    @Autowired SlotRepository slots;
    @Autowired AppointmentRepository appointments;
    @Autowired PasswordEncoder encoder;
    @Autowired JwtService jwt;
    @Autowired Clock clock;
    @Autowired RequestIdFilter requestIdFilter;       // servlet filters are not part of MockMvc unless added

    MockMvc mvc;
    String provider;
    String customer;
    String other;
    List<Long> slotIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(requestIdFilter).apply(springSecurity()).build();
        appointments.deleteAll();
        slots.deleteAll();
        providers.deleteAll();
        users.deleteAll();
        User p = users.save(new User("prov", encoder.encode("provider123"), "Dr. Dent", Role.SERVICE_PROVIDER));
        users.save(new User("cust", encoder.encode("customer123"), "Customer", Role.CUSTOMER));
        users.save(new User("other", encoder.encode("customer123"), "Other", Role.CUSTOMER));
        Provider saved = providers.save(new Provider(p, "Dentist", "Teeth", "Pune"));
        slotIds.clear();
        for (int day = 2; day <= 6; day++) {
            LocalDateTime start = LocalDate.now(clock).plusDays(day).atTime(10, 0);
            slotIds.add(slots.save(new Slot(saved, start, start.plusMinutes(30))).getId());
        }
        provider = "Bearer " + jwt.generateToken("prov", "SERVICE_PROVIDER");
        customer = "Bearer " + jwt.generateToken("cust", "CUSTOMER");
        other = "Bearer " + jwt.generateToken("other", "CUSTOMER");
    }

    private String body(long slotId) {
        return "{\"slotId\":" + slotId + ",\"reason\":\"Check-up\"}";
    }

    private long idOf(String json) {
        return Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
    }

    private String book(String token, long slotId) throws Exception {
        return mvc.perform(post("/api/appointments").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(body(slotId)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
    }

    @Test
    void aDoubleClickAnswers201ThenTheSameAppointmentWith200() throws Exception {
        String first = book(customer, slotIds.get(0));
        String retry = mvc.perform(post("/api/appointments").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON).content(body(slotIds.get(0))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        Assertions.assertEquals(idOf(first), idOf(retry));
        Assertions.assertEquals(1, appointments.count());
        mvc.perform(post("/api/appointments").header("Authorization", other).contentType(MediaType.APPLICATION_JSON).content(body(slotIds.get(0))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.message").value(containsString("just been taken")));
    }

    @Test
    void theReasonCanTravelInTheBodyAndTheOldQueryFormStillWorks() throws Exception {
        long a = idOf(book(customer, slotIds.get(0)));
        mvc.perform(post("/api/appointments/" + a + "/cancel").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Changed my mind\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED")).andExpect(jsonPath("$.cancelReason").value("Changed my mind"));
        long b = idOf(book(customer, slotIds.get(1)));
        mvc.perform(delete("/api/appointments/" + b).param("reason", "Clash").header("Authorization", customer))
                .andExpect(status().isOk()).andExpect(jsonPath("$.cancelReason").value("Clash"));
        long c = idOf(book(customer, slotIds.get(2)));
        mvc.perform(post("/api/appointments/" + c + "/cancel").header("Authorization", customer)).andExpect(status().isOk());
        mvc.perform(post("/api/appointments/" + c + "/cancel").header("Authorization", other).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void myAppointmentsPageAndRejectBadValues() throws Exception {
        for (int i = 0; i < 4; i++) {
            book(customer, slotIds.get(i));
        }
        mvc.perform(get("/api/appointments/my?scope=upcoming&size=3&page=0").header("Authorization", customer)).andExpect(jsonPath("$.length()").value(3));
        mvc.perform(get("/api/appointments/my?scope=upcoming&size=3&page=1").header("Authorization", customer)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/appointments/my?scope=upcoming").header("Authorization", customer)).andExpect(jsonPath("$.length()").value(4));
        mvc.perform(get("/api/appointments/my?scope=upcoming&size=0").header("Authorization", customer)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.size").exists());
        mvc.perform(get("/api/appointments/my?size=2").header("Authorization", customer)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.scope").exists());
    }

    @Test
    void theProvidersListFiltersAndPages() throws Exception {
        for (int i = 0; i < 4; i++) {
            book(i % 2 == 0 ? customer : other, slotIds.get(i));
        }
        mvc.perform(get("/api/provider/appointments").header("Authorization", provider)).andExpect(jsonPath("$.length()").value(4));
        mvc.perform(get("/api/provider/appointments?status=PENDING&size=3&page=1").header("Authorization", provider)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/provider/appointments?search=other").header("Authorization", provider)).andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get("/api/provider/appointments?size=1000").header("Authorization", provider)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/provider/appointments").header("Authorization", customer)).andExpect(status().isForbidden());
        mvc.perform(get("/api/provider/dashboard").header("Authorization", provider)).andExpect(jsonPath("$.pending").value(4));
    }

    @Test
    void healthIsPublicAndEveryResponseCarriesARequestId() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"))
                .andExpect(header().string("X-Request-Id", matchesPattern("[A-Za-z0-9_-]{8,64}")));
        mvc.perform(get("/api/providers")).andExpect(status().isUnauthorized()).andExpect(header().exists("X-Request-Id"));
        mvc.perform(get("/api/health").header("X-Request-Id", "my-trace-id-12345")).andExpect(header().string("X-Request-Id", "my-trace-id-12345"));
    }

    @Test
    void wrongPasswordsLockOnlyTheGuessersAddress() throws Exception {
        String wrong = "{\"username\":\"prov\",\"password\":\"nope-nope\"}";
        for (int i = 0; i < 5; i++) {
            mvc.perform(post("/api/auth/login").with(from("203.0.113.9")).contentType(MediaType.APPLICATION_JSON).content(wrong)).andExpect(status().isUnauthorized());
        }
        mvc.perform(post("/api/auth/login").with(from("203.0.113.9")).contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"prov\",\"password\":\"provider123\"}"))
                .andExpect(status().isTooManyRequests());
        mvc.perform(post("/api/auth/login").with(from("198.51.100.4")).contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"prov\",\"password\":\"provider123\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("SERVICE_PROVIDER"));
    }

    private static RequestPostProcessor from(String address) {
        return request -> {
            request.setRemoteAddr(address);
            return request;
        };
    }
}
