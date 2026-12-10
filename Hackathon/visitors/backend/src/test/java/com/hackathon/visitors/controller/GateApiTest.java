package com.hackathon.visitors.controller;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import com.hackathon.visitors.entity.Role;
import com.hackathon.visitors.entity.User;
import com.hackathon.visitors.repo.UserRepository;
import com.hackathon.visitors.repo.VisitRepository;
import com.hackathon.visitors.security.JwtService;
import com.hackathon.visitors.security.RequestIdFilter;

@SpringBootTest
@ActiveProfiles("test")
class GateApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired VisitRepository visits;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String guard;
    String employee;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(RequestIdFilter.class)).apply(springSecurity()).build();
        visits.deleteAll();
        users.deleteAll();
        users.save(new User("guard", "x", "Guard", Role.SECURITY_ADMIN));
        users.save(new User("emp", "x", "Emp", Role.EMPLOYEE));
        guard = "Bearer " + jwt.generateToken("guard", "SECURITY_ADMIN");
        employee = "Bearer " + jwt.generateToken("emp", "EMPLOYEE");
    }

    @Test
    void healthIsPublicAndEveryAnswerCarriesARequestId() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"))
                .andExpect(header().exists("X-Request-Id"));
    }

    @Test
    void walkInCheckOutAndTheRoleBoundaries() throws Exception {
        String body = "{\"visitorName\":\"Walk\",\"phone\":\"9845011201\",\"purpose\":\"Delivery\",\"hostUsername\":\"emp\",\"idType\":\"PAN\",\"idLast4\":\"1234\"}";
        mvc.perform(post("/api/security/visitors").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/security/visitors").header("Authorization", guard).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.hostUsername").exists());
        mvc.perform(post("/api/security/visitors").header("Authorization", guard).contentType(MediaType.APPLICATION_JSON)
                .content(body.replace("1234", "123456789012"))).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.idLast4").exists());
        String made = mvc.perform(post("/api/security/visitors").header("Authorization", guard).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.walkIn").value(true)).andReturn().getResponse().getContentAsString();
        long id = Long.parseLong(made.replaceAll(".*?\"id\":(\\d+).*", "$1"));
        mvc.perform(get("/api/visitors/arrivals").header("Authorization", employee)).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].idLast4").doesNotExist());
        mvc.perform(get("/api/security/visitors/" + id).header("Authorization", guard)).andExpect(jsonPath("$.visit.idLast4").value("1234"))
                .andExpect(jsonPath("$.events[0].type").value("WALK_IN"));
        mvc.perform(get("/api/security/visitors/" + id).header("Authorization", employee)).andExpect(status().isForbidden());
        mvc.perform(put("/api/security/visitors/" + id + "/check-out").header("Authorization", guard)).andExpect(status().isOk());
        mvc.perform(put("/api/security/visitors/" + id + "/undo-check-in").header("Authorization", guard)).andExpect(status().isConflict());
        mvc.perform(get("/api/visitors/my/summary").header("Authorization", employee)).andExpect(jsonPath("$.history").value(1));
        mvc.perform(get("/api/visitors/my?when=nonsense").header("Authorization", employee)).andExpect(status().isBadRequest());
    }
}
