package com.hackathon.warranty.controller;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import com.hackathon.warranty.entity.Role;
import com.hackathon.warranty.entity.User;
import com.hackathon.warranty.repo.ClaimRepository;
import com.hackathon.warranty.repo.ProductRepository;
import com.hackathon.warranty.repo.UserRepository;
import com.hackathon.warranty.security.JwtService;
import com.hackathon.warranty.security.RequestIdFilter;

@SpringBootTest
@ActiveProfiles("test")
class ClaimApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired ProductRepository products;
    @Autowired ClaimRepository claims;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String agent;
    String customer;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(RequestIdFilter.class)).apply(springSecurity()).build();
        claims.deleteAll();
        products.deleteAll();
        users.deleteAll();
        users.save(new User("agent", "x", "Agent", Role.SERVICE_AGENT));
        users.save(new User("cust", "x", "Cust", Role.CUSTOMER));
        agent = "Bearer " + jwt.generateToken("agent", "SERVICE_AGENT");
        customer = "Bearer " + jwt.generateToken("cust", "CUSTOMER");
    }

    private long id(String json) {
        return Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
    }

    private String product(String serial) {
        return "{\"name\":\"TV\",\"brand\":\"Sony\",\"category\":\"TELEVISION\",\"serialNumber\":\"" + serial + "\",\"purchaseDate\":\""
                + LocalDate.now().minusMonths(1) + "\",\"warrantyMonths\":24}";
    }

    @Test
    void healthIsPublicAndEveryAnswerCarriesARequestId() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"))
                .andExpect(header().exists("X-Request-Id"));
    }

    @Test
    void receiptMessagesAndTheRoleBoundaries() throws Exception {
        mvc.perform(post("/api/products").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON).content(product("---")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.serialNumber").exists());
        long pid = id(mvc.perform(post("/api/products").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON)
                .content(product("TV-900"))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        mvc.perform(post("/api/products/" + pid + "/receipt?name=bill.pdf").header("Authorization", customer)
                .contentType(MediaType.APPLICATION_OCTET_STREAM).content("%PDF-1.4 x".getBytes()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.receiptFile").value("bill.pdf"));
        mvc.perform(get("/api/agent/products/" + pid + "/receipt").header("Authorization", agent))
                .andExpect(status().isOk()).andExpect(content().contentType(MediaType.APPLICATION_PDF));
        mvc.perform(get("/api/agent/products/" + pid + "/receipt").header("Authorization", customer)).andExpect(status().isForbidden());
        long cid = id(mvc.perform(post("/api/claims").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"productId\":" + pid + ",\"issueDescription\":\"Lines\"}")).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        mvc.perform(put("/api/agent/claims/" + cid + "/request-info").header("Authorization", agent).contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"Photo please\"}")).andExpect(jsonPath("$.status").value("NEEDS_INFO"));
        mvc.perform(post("/api/claims/" + cid + "/messages").header("Authorization", agent).contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"x\"}")).andExpect(status().isForbidden());
        mvc.perform(post("/api/claims/" + cid + "/messages").header("Authorization", customer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"Sent\"}")).andExpect(jsonPath("$.status").value("PENDING"));
        mvc.perform(get("/api/claims/" + cid).header("Authorization", customer)).andExpect(jsonPath("$.events.length()").value(3))
                .andExpect(jsonPath("$.claim.number").value("WC-" + (1000 + cid)));
        mvc.perform(get("/api/agent/claims/" + cid).header("Authorization", customer)).andExpect(status().isForbidden());
        mvc.perform(delete("/api/products/" + pid).header("Authorization", customer)).andExpect(status().isConflict());
        mvc.perform(get("/api/agent/products?serial=tv-900").header("Authorization", agent)).andExpect(jsonPath("$.removable").value(false));
        mvc.perform(post("/api/claims/" + cid + "/withdraw").header("Authorization", customer)).andExpect(jsonPath("$.status").value("WITHDRAWN"));
        mvc.perform(get("/api/claims/999999").header("Authorization", customer)).andExpect(status().isNotFound());
    }
}
