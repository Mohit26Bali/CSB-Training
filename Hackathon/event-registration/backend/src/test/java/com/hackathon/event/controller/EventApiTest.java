package com.hackathon.event.controller;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDateTime;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import com.hackathon.event.entity.Event;
import com.hackathon.event.entity.Role;
import com.hackathon.event.entity.User;
import com.hackathon.event.repo.EventRepository;
import com.hackathon.event.repo.RegistrationRepository;
import com.hackathon.event.repo.UserRepository;
import com.hackathon.event.security.JwtService;

/** The new endpoints and parameters, through the real security chain. */
@SpringBootTest
@ActiveProfiles("test")
class EventApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired EventRepository events;
    @Autowired RegistrationRepository registrations;
    @Autowired PasswordEncoder encoder;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String admin;
    String employee;
    String other;
    long morning;
    long overlapping;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        registrations.deleteAll();
        events.deleteAll();
        users.deleteAll();
        users.save(new User("adm", encoder.encode("admin123"), "Admin", Role.EVENT_ADMIN));
        users.save(new User("emp", encoder.encode("employee123"), "Emp", Role.EMPLOYEE));
        users.save(new User("other", encoder.encode("employee123"), "Other", Role.EMPLOYEE));
        LocalDateTime day = LocalDateTime.now().plusDays(5).withHour(9).withMinute(0).withSecond(0).withNano(0);
        morning = events.save(published("Morning Talk", day, 3)).getId();
        overlapping = events.save(published("Noon Workshop", day.plusHours(2), 3)).getId();
        admin = "Bearer " + jwt.generateToken("adm", "EVENT_ADMIN");
        employee = "Bearer " + jwt.generateToken("emp", "EMPLOYEE");
        other = "Bearer " + jwt.generateToken("other", "EMPLOYEE");
    }

    private Event published(String title, LocalDateTime start, int hours) {
        Event e = new Event(title, "Workshop", "Room 1", "Details", start, start.plusHours(hours), 5, "adm");
        e.publish();
        return e;
    }

    private long register(String token, long eventId, String extra) throws Exception {
        String json = mvc.perform(post("/api/registrations").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"eventId\":" + eventId + extra + "}")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
    }

    @Test
    void anOverlapIsRefusedUntilConfirmed() throws Exception {
        register(employee, morning, "");
        mvc.perform(post("/api/registrations").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"eventId\":" + overlapping + "}")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("overlaps 'Morning Talk'")));
        register(employee, overlapping, ",\"allowOverlap\":true");
        mvc.perform(get("/api/events").header("Authorization", other)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].clashesWith.length()").value(0));
    }

    @Test
    void theEventListNamesAClashForTheCaller() throws Exception {
        register(employee, morning, "");
        mvc.perform(get("/api/events").header("Authorization", employee)).andExpect(status().isOk())
                .andExpect(jsonPath("$[1].title").value("Noon Workshop")).andExpect(jsonPath("$[1].clashesWith[0]").value("Morning Talk"));
    }

    @Test
    void cancelWithAndWithoutAReason() throws Exception {
        long id = register(employee, morning, "");
        mvc.perform(post("/api/registrations/" + id + "/cancel").header("Authorization", employee))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED")).andExpect(jsonPath("$.cancelledBy").value("emp"));
        long again = register(employee, morning, "");
        mvc.perform(post("/api/registrations/" + again + "/cancel").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Flu\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.cancelReason").value("Flu"));
        mvc.perform(post("/api/registrations/" + again + "/cancel").header("Authorization", other)).andExpect(status().isForbidden());
        mvc.perform(post("/api/registrations/" + again + "/cancel")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/registrations/999999/cancel").header("Authorization", employee)).andExpect(status().isNotFound());
        mvc.perform(post("/api/registrations/" + again + "/cancel").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"" + "x".repeat(301) + "\"}")).andExpect(status().isBadRequest());
    }

    @Test
    void cancellingAnEventWithAReasonIsShownToTheRegistered() throws Exception {
        register(employee, morning, "");
        mvc.perform(post("/api/admin/events/" + morning + "/cancel").header("Authorization", employee)).andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/events/" + morning + "/cancel").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Venue flooded\"}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED")).andExpect(jsonPath("$.cancelReason").value("Venue flooded"));
        mvc.perform(get("/api/registrations/my").header("Authorization", employee)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].cancelledByOrganiser").value(true)).andExpect(jsonPath("$[0].eventCancelReason").value("Venue flooded"));
    }

    @Test
    void removingAParticipantNeedsAReasonAndAnAdmin() throws Exception {
        long id = register(employee, morning, "");
        String url = "/api/admin/registrations/" + id + "/remove";
        mvc.perform(post(url).header("Authorization", employee).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"x\"}")).andExpect(status().isForbidden());
        mvc.perform(post(url).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.reason").exists());
        mvc.perform(post(url).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Left the company\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.cancelledByOrganiser").value(true)).andExpect(jsonPath("$.cancelReason").value("Left the company"));
        mvc.perform(post(url).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Again\"}")).andExpect(status().isConflict());
    }

    @Test
    void oneEventCanBeReadByTheAdminOnly() throws Exception {
        mvc.perform(get("/api/admin/events/" + morning).header("Authorization", admin)).andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Morning Talk"));
        mvc.perform(get("/api/admin/events/" + morning).header("Authorization", employee)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/events/999999").header("Authorization", admin)).andExpect(status().isNotFound());
    }

    @Test
    void listsTakeSearchScopeAndPagingParameters() throws Exception {
        register(employee, morning, "");
        mvc.perform(get("/api/events?search=noon&page=0&size=5").header("Authorization", employee))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].title").value("Noon Workshop"));
        mvc.perform(get("/api/events?size=500").header("Authorization", employee)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/registrations/my?scope=upcoming&page=0&size=1").header("Authorization", employee)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/registrations/my?scope=someday").header("Authorization", employee)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/events?status=PUBLISHED&search=morning&page=0&size=1").header("Authorization", admin)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/admin/events/" + morning + "/participants?search=emp&page=0&size=5").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].username").value("emp"));
        mvc.perform(get("/api/admin/dashboard").header("Authorization", admin)).andExpect(jsonPath("$.fullEvents").exists()).andExpect(jsonPath("$.startingThisWeek").exists());
    }
}
