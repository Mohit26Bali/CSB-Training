package com.hackathon.helpdesk.controller;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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

import com.hackathon.helpdesk.entity.Role;
import com.hackathon.helpdesk.entity.User;
import com.hackathon.helpdesk.repo.AttachmentRepository;
import com.hackathon.helpdesk.repo.TicketCommentRepository;
import com.hackathon.helpdesk.repo.TicketEventRepository;
import com.hackathon.helpdesk.repo.TicketRepository;
import com.hackathon.helpdesk.repo.UserRepository;
import com.hackathon.helpdesk.security.JwtService;
import com.hackathon.helpdesk.security.RequestIdFilter;

/** The new endpoints over HTTP: files in and out, who may call what, and the health and request-id additions. */
@SpringBootTest
@ActiveProfiles("test")
class TicketApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired TicketRepository tickets;
    @Autowired TicketCommentRepository comments;
    @Autowired TicketEventRepository events;
    @Autowired AttachmentRepository files;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String agent;
    String employee;
    String other;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(RequestIdFilter.class)).apply(springSecurity()).build();
        files.deleteAll();
        events.deleteAll();
        comments.deleteAll();
        tickets.deleteAll();
        users.deleteAll();
        users.save(new User("agent", "x", "Agent", Role.SUPPORT_AGENT));
        users.save(new User("emp", "x", "Emp", Role.EMPLOYEE));
        users.save(new User("other", "x", "Other", Role.EMPLOYEE));
        agent = "Bearer " + jwt.generateToken("agent", "SUPPORT_AGENT");
        employee = "Bearer " + jwt.generateToken("emp", "EMPLOYEE");
        other = "Bearer " + jwt.generateToken("other", "EMPLOYEE");
    }

    @Test
    void filesActionsAndCountsOverHttp() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(header().exists("X-Request-Id"));
        String json = mvc.perform(post("/api/tickets").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"VPN\",\"description\":\"drops\",\"category\":\"NETWORK\",\"priority\":\"HIGH\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
        String detail = mvc.perform(post("/api/tickets/" + id + "/attachments?name=err.log").header("Authorization", employee)
                .contentType(MediaType.TEXT_PLAIN).content("<script>alert(1)</script>")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.attachments[0].contentType").value("text/plain")).andReturn().getResponse().getContentAsString();
        long file = Long.parseLong(detail.replaceAll(".*\"attachments\":\\[\\{\"id\":(\\d+).*", "$1"));
        mvc.perform(get("/api/tickets/" + id + "/attachments/" + file).header("Authorization", agent)).andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.startsWith("attachment")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff")).andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_PLAIN));
        mvc.perform(get("/api/tickets/" + id + "/attachments/" + file).header("Authorization", other)).andExpect(status().isNotFound());
        mvc.perform(put("/api/agent/tickets/" + id + "/triage").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"priority\":\"LOW\"}")).andExpect(status().isForbidden());
        for (String action : new String[] { "cancel", "confirm", "reopen" }) {
            mvc.perform(post("/api/tickets/" + id + "/" + action).header("Authorization", agent)).andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/agent/tickets/counts").header("Authorization", agent)).andExpect(jsonPath("$.active").value(1));
        mvc.perform(get("/api/tickets/similar?category=NETWORK").header("Authorization", employee)).andExpect(jsonPath("$.count").value(1));
        mvc.perform(post("/api/tickets/" + id + "/cancel").header("Authorization", employee)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }
}
