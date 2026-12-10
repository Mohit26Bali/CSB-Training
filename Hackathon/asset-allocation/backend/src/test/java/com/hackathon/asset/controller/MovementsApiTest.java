package com.hackathon.asset.controller;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import com.hackathon.asset.entity.Asset;
import com.hackathon.asset.entity.AssetCategory;
import com.hackathon.asset.entity.AssetCondition;
import com.hackathon.asset.entity.Role;
import com.hackathon.asset.entity.User;
import com.hackathon.asset.repo.AssetEventRepository;
import com.hackathon.asset.repo.AssetRepository;
import com.hackathon.asset.repo.AssignmentRepository;
import com.hackathon.asset.repo.UserRepository;
import com.hackathon.asset.security.JwtService;
import com.hackathon.asset.security.RequestIdFilter;

/** The new endpoints over HTTP: who may call them, what they answer, and the health and request-id additions. */
@SpringBootTest
@ActiveProfiles("test")
class MovementsApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired AssetRepository assets;
    @Autowired AssignmentRepository assignments;
    @Autowired AssetEventRepository events;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String admin;
    String employee;
    long assetId;
    long employeeId;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(RequestIdFilter.class)).apply(springSecurity()).build();
        events.deleteAll();
        assignments.deleteAll();
        assets.deleteAll();
        users.deleteAll();
        users.save(new User("adm", "x", "Admin", Role.ASSET_ADMIN));
        employeeId = users.save(new User("emp", "x", "Employee", Role.EMPLOYEE)).getId();
        users.save(new User("two", "x", "Second", Role.EMPLOYEE));
        assetId = assets.save(new Asset("LT-1001", "LT00001111", "Dell", AssetCategory.LAPTOP, null, null, null, new BigDecimal("1"), AssetCondition.POOR, null)).getId();
        admin = "Bearer " + jwt.generateToken("adm", "ASSET_ADMIN");
        employee = "Bearer " + jwt.generateToken("emp", "EMPLOYEE");
    }

    private static long idOf(String json) {
        return Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
    }

    @Test
    void healthIsPublicAndEveryResponseCarriesARequestId() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP")).andExpect(header().exists("X-Request-Id"));
        mvc.perform(get("/api/health").header("X-Request-Id", "abcdef123456")).andExpect(header().string("X-Request-Id", "abcdef123456"));
        mvc.perform(get("/api/health").header("X-Request-Id", "bad id\n")).andExpect(header().string("X-Request-Id", org.hamcrest.Matchers.not("bad id\n")));
    }

    @Test
    void anEmployeeCannotCallAnyOfTheAdminMoves() throws Exception {
        for (String path : new String[] { "/api/admin/assets/" + assetId + "/lost", "/api/admin/assets/" + assetId + "/found",
                "/api/admin/assignments/1/cancel", "/api/admin/employees/" + employeeId + "/collect" }) {
            mvc.perform(post(path).header("Authorization", employee)).andExpect(status().isForbidden());
        }
        mvc.perform(put("/api/admin/employees/" + employeeId + "/active?value=false").header("Authorization", employee)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/assets/" + assetId + "/events").header("Authorization", employee)).andExpect(status().isForbidden());
        mvc.perform(post("/api/my/assignments/1/withdraw").header("Authorization", admin)).andExpect(status().isForbidden());
    }

    @Test
    void thePoorConfirmationTransferWithdrawLostAndLogOverHttp() throws Exception {
        mvc.perform(post("/api/admin/assets/" + assetId + "/assign").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"employeeUsername\":\"emp\"}")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(containsString("Confirm to assign anyway")));
        long id = idOf(mvc.perform(post("/api/admin/assets/" + assetId + "/assign").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"employeeUsername\":\"emp\",\"allowPoor\":true}")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.canCancel").value(true)).andReturn().getResponse().getContentAsString());
        mvc.perform(post("/api/my/assignments/" + id + "/return").header("Authorization", employee)).andExpect(status().isOk())
                .andExpect(jsonPath("$.canWithdrawReturn").value(true));
        mvc.perform(post("/api/my/assignments/" + id + "/withdraw").header("Authorization", employee)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ASSIGNED"));
        mvc.perform(put("/api/admin/assignments/" + id + "/due").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.dueDate").exists());
        mvc.perform(post("/api/admin/assignments/" + id + "/transfer").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"employeeUsername\":\"two\"}")).andExpect(status().isCreated()).andExpect(jsonPath("$.employeeUsername").value("two"));
        mvc.perform(post("/api/admin/assets/" + assetId + "/lost").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"note\":\"" + "x".repeat(301) + "\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/admin/assets/" + assetId + "/lost").header("Authorization", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("LOST"));
        mvc.perform(get("/api/admin/assets/counts").header("Authorization", admin)).andExpect(jsonPath("$.byStatus.LOST").value(1));
        mvc.perform(get("/api/admin/assets/" + assetId + "/events?page=0&size=2").header("Authorization", admin))
                .andExpect(jsonPath("$.length()").value(2)).andExpect(jsonPath("$[0].type").value("LOST"));
        mvc.perform(post("/api/admin/assets/" + assetId + "/found").header("Authorization", admin)).andExpect(status().isOk());
        mvc.perform(get("/api/admin/employees?view=nobody").header("Authorization", admin)).andExpect(status().isBadRequest());
        mvc.perform(put("/api/admin/employees/" + employeeId + "/active?value=false").header("Authorization", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false));
        mvc.perform(get("/api/admin/employees?view=former").header("Authorization", admin)).andExpect(jsonPath("$.length()").value(1));
        // switched off means signed out too
        mvc.perform(get("/api/my/assets").header("Authorization", employee)).andExpect(status().isUnauthorized());
    }
}
