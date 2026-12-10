package com.hackathon.expense.controller;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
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

import com.hackathon.expense.entity.Role;
import com.hackathon.expense.entity.User;
import com.hackathon.expense.repo.ExpenseEventRepository;
import com.hackathon.expense.repo.ExpenseRepository;
import com.hackathon.expense.repo.ReceiptRepository;
import com.hackathon.expense.repo.UserRepository;
import com.hackathon.expense.security.JwtService;
import com.hackathon.expense.security.RequestIdFilter;

/** The new endpoints over HTTP: the file body, who may read it, the export, and the health and request-id additions. */
@SpringBootTest
@ActiveProfiles("test")
class ClaimApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired ExpenseRepository expenses;
    @Autowired ReceiptRepository receipts;
    @Autowired ExpenseEventRepository events;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String manager;
    String employee;
    String other;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(RequestIdFilter.class)).apply(springSecurity()).build();
        receipts.deleteAll();
        events.deleteAll();
        expenses.deleteAll();
        users.deleteAll();
        users.save(new User("manager", "x", "Manager", Role.MANAGER));
        users.save(new User("emp", "x", "Emp", Role.EMPLOYEE));
        users.save(new User("other", "x", "Other", Role.EMPLOYEE));
        manager = "Bearer " + jwt.generateToken("manager", "MANAGER");
        employee = "Bearer " + jwt.generateToken("emp", "EMPLOYEE");
        other = "Bearer " + jwt.generateToken("other", "EMPLOYEE");
    }

    @Test
    void healthIsPublicAndResponsesCarryARequestId() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP")).andExpect(header().exists("X-Request-Id"));
    }

    @Test
    void receiptDownloadReturnReturnPaymentAndExport() throws Exception {
        String json = mvc.perform(post("/api/expenses").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"expenseDate\":\"" + LocalDate.now() + "\",\"category\":\"TRAVEL\",\"amount\":900,\"description\":\"Taxi\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
        mvc.perform(put("/api/expenses/" + id + "/receipt?name=bill.pdf").header("Authorization", employee)
                .contentType(MediaType.APPLICATION_PDF).content("%PDF-1.4 abc".getBytes())).andExpect(status().isOk()).andExpect(jsonPath("$.hasReceipt").value(true));
        mvc.perform(get("/api/expenses/" + id + "/receipt").header("Authorization", employee)).andExpect(status().isOk())
                .andExpect(content().contentType("application/pdf")).andExpect(header().string("X-Content-Type-Options", "nosniff"));
        mvc.perform(get("/api/expenses/" + id + "/receipt").header("Authorization", other)).andExpect(status().isNotFound());
        mvc.perform(get("/api/manager/expenses/" + id + "/receipt").header("Authorization", manager)).andExpect(status().isOk());
        mvc.perform(get("/api/manager/expenses/" + id + "/receipt").header("Authorization", employee)).andExpect(status().isForbidden());
        mvc.perform(put("/api/manager/expenses/" + id + "/return").header("Authorization", manager).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.note").exists());
        mvc.perform(put("/api/manager/expenses/" + id + "/approve").header("Authorization", manager)).andExpect(status().isOk());
        mvc.perform(post("/api/manager/payments").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"ids\":[" + id + "],\"reference\":\"x\"}")).andExpect(status().isForbidden());
        mvc.perform(post("/api/manager/payments").header("Authorization", manager).contentType(MediaType.APPLICATION_JSON)
                .content("{\"ids\":[" + id + "],\"reference\":\"NEFT-7\"}")).andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("PAID"));
        mvc.perform(get("/api/manager/expenses/export?from=" + LocalDate.now().minusDays(5) + "&to=" + LocalDate.now()).header("Authorization", manager))
                .andExpect(status().isOk()).andExpect(content().string(org.hamcrest.Matchers.containsString("NEFT-7")));
        mvc.perform(get("/api/expenses/" + id + "/history").header("Authorization", employee)).andExpect(jsonPath("$.length()").value(4));
    }
}
