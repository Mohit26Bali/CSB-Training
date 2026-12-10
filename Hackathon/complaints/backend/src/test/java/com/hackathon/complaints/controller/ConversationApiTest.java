package com.hackathon.complaints.controller;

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

import com.hackathon.complaints.entity.Role;
import com.hackathon.complaints.entity.User;
import com.hackathon.complaints.repo.ComplaintEventRepository;
import com.hackathon.complaints.repo.ComplaintRepository;
import com.hackathon.complaints.repo.UserRepository;
import com.hackathon.complaints.security.JwtService;
import com.hackathon.complaints.security.RequestIdFilter;

/** The new endpoints over HTTP: who may call them, what they answer, and the health and request-id additions. */
@SpringBootTest
@ActiveProfiles("test")
class ConversationApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired ComplaintRepository complaints;
    @Autowired ComplaintEventRepository events;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String agent;
    String customer;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(RequestIdFilter.class)).apply(springSecurity()).build();
        events.deleteAll();
        complaints.deleteAll();
        users.deleteAll();
        users.save(new User("agent", "x", "Agent", Role.SUPPORT_AGENT));
        users.save(new User("cust", "x", "Cust", Role.CUSTOMER));
        agent = "Bearer " + jwt.generateToken("agent", "SUPPORT_AGENT");
        customer = "Bearer " + jwt.generateToken("cust", "CUSTOMER");
    }

    private long file() throws Exception {
        String json = mvc.perform(post("/api/complaints").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"subject\":\"Charged twice\",\"description\":\"Twice\",\"category\":\"BILLING\",\"priority\":\"HIGH\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
    }

    @Test
    void healthIsPublicAndResponsesCarryARequestId() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP")).andExpect(header().exists("X-Request-Id"));
    }

    @Test
    void eachRoleOnlyReachesItsOwnMoves() throws Exception {
        long id = file();
        mvc.perform(post("/api/agent/complaints/" + id + "/messages").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"x\",\"internal\":true}")).andExpect(status().isForbidden());
        mvc.perform(put("/api/agent/complaints/" + id + "/triage").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"priority\":\"LOW\"}")).andExpect(status().isForbidden());
        mvc.perform(get("/api/agent/complaints/counts").header("Authorization", customer)).andExpect(status().isForbidden());
        for (String action : new String[] { "withdraw", "confirm", "reopen" }) {
            mvc.perform(post("/api/complaints/" + id + "/" + action).header("Authorization", agent)).andExpect(status().isForbidden());
        }
    }

    @Test
    void theConversationAndTargetsOverHttp() throws Exception {
        long id = file();
        mvc.perform(get("/api/complaints/similar?category=BILLING").header("Authorization", customer)).andExpect(jsonPath("$.count").value(1));
        mvc.perform(post("/api/complaints/" + id + "/messages").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"\"}")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.text").value("Write a message"));
        mvc.perform(post("/api/complaints/" + id + "/messages").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"Any news?\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.responseDueAt").exists());
        mvc.perform(post("/api/agent/complaints/" + id + "/messages").header("Authorization", agent).contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"Internal\",\"internal\":true}")).andExpect(status().isOk());
        mvc.perform(get("/api/complaints/" + id).header("Authorization", customer)).andExpect(jsonPath("$.timeline.length()").value(2));
        mvc.perform(get("/api/complaints/" + id).header("Authorization", agent)).andExpect(jsonPath("$.timeline.length()").value(3));
        mvc.perform(get("/api/agent/complaints/counts").header("Authorization", agent)).andExpect(jsonPath("$.active").value(1));
        mvc.perform(get("/api/agent/complaints?active=true&page=0&size=5").header("Authorization", agent)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(post("/api/complaints/" + id + "/withdraw").header("Authorization", customer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WITHDRAWN"));
    }
}
