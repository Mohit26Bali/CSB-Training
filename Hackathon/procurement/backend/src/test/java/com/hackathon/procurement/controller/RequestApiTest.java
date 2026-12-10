package com.hackathon.procurement.controller;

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

import com.hackathon.procurement.entity.Role;
import com.hackathon.procurement.entity.User;
import com.hackathon.procurement.repo.PurchaseRequestRepository;
import com.hackathon.procurement.repo.UserRepository;
import com.hackathon.procurement.security.JwtService;
import com.hackathon.procurement.security.RequestIdFilter;

@SpringBootTest
@ActiveProfiles("test")
class RequestApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired PurchaseRequestRepository requests;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String manager;
    String employee;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(RequestIdFilter.class)).apply(springSecurity()).build();
        requests.deleteAll();
        users.deleteAll();
        users.save(new User("pm", "x", "Procurement", Role.PROCUREMENT_MANAGER));
        users.save(new User("emp", "x", "Emp", Role.EMPLOYEE));
        manager = "Bearer " + jwt.generateToken("pm", "PROCUREMENT_MANAGER");
        employee = "Bearer " + jwt.generateToken("emp", "EMPLOYEE");
    }

    private static String body(String quantity) {
        return "{\"itemName\":\"Chair\",\"category\":\"FURNITURE\",\"quantity\":" + quantity
                + ",\"estimatedUnitCost\":100,\"justification\":\"Back pain\"}";
    }

    private long create() throws Exception {
        String made = mvc.perform(post("/api/requests").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content(body("2"))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return Long.parseLong(made.replaceAll(".*\"id\":(\\d+).*", "$1"));
    }

    @Test
    void healthIsPublicAndEveryAnswerCarriesARequestId() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"))
                .andExpect(header().exists("X-Request-Id"));
    }

    @Test
    void aFractionalQuantityIsRefusedNotCut() throws Exception {
        mvc.perform(post("/api/requests").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON).content(body("1.5")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.quantity").value("Quantity must be a whole number"));
    }

    @Test
    void detailCancelAndTheRoleBoundaries() throws Exception {
        long id = create();
        String mine = "/api/requests/" + id;
        String theirs = "/api/manager/requests/" + id;
        mvc.perform(get(mine).header("Authorization", employee)).andExpect(status().isOk())
                .andExpect(jsonPath("$.request.number").value("PR-" + (1000 + id))).andExpect(jsonPath("$.events[0].type").value("SUBMITTED"));
        mvc.perform(get(theirs).header("Authorization", employee)).andExpect(status().isForbidden());
        mvc.perform(put(theirs + "/cancel").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"x\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post(mine + "/withdraw").header("Authorization", manager)).andExpect(status().isForbidden());
        mvc.perform(put(theirs + "/approve").header("Authorization", manager)).andExpect(status().isOk());
        mvc.perform(put(theirs + "/order").header("Authorization", manager).contentType(MediaType.APPLICATION_JSON).content("{\"actualTotal\":-1}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.actualTotal").exists());
        mvc.perform(put(theirs + "/cancel").header("Authorization", manager).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"No stock\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED")).andExpect(jsonPath("$.closeReason").value("No stock"));
        mvc.perform(get("/api/requests/similar?category=FURNITURE").header("Authorization", employee)).andExpect(jsonPath("$.count").value(0));
        mvc.perform(get("/api/requests/999999").header("Authorization", employee)).andExpect(status().isNotFound());
    }
}
