package com.hackathon.scholarship.controller;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import com.hackathon.scholarship.security.RequestIdFilter;

@SpringBootTest
@ActiveProfiles("test")
class HealthAndRequestIdTest {

    @Autowired WebApplicationContext context;

    @Test
    void healthIsPublicAndCarriesARequestId() throws Exception {
        MockMvcBuilders.webAppContextSetup(context).addFilters(new RequestIdFilter()).apply(springSecurity()).build()
                .perform(get("/api/health"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP")).andExpect(header().exists("X-Request-Id"));
    }
}
