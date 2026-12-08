package com.hackathon.scholarship.controller;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;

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

import com.hackathon.scholarship.entity.Role;
import com.hackathon.scholarship.entity.ScholarshipProgram;
import com.hackathon.scholarship.entity.User;
import com.hackathon.scholarship.repo.ApplicationRepository;
import com.hackathon.scholarship.repo.ScholarshipProgramRepository;
import com.hackathon.scholarship.repo.UserRepository;
import com.hackathon.scholarship.security.JwtService;

/** The new endpoints and parameters, through the real security chain. */
@SpringBootTest
@ActiveProfiles("test")
class ScholarshipApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired ScholarshipProgramRepository programs;
    @Autowired ApplicationRepository applications;
    @Autowired PasswordEncoder encoder;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String admin;
    String student;
    String other;
    long programId;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        applications.deleteAll();
        programs.deleteAll();
        users.deleteAll();
        users.save(new User("admin", encoder.encode("admin123"), "Admin", Role.SCHOLARSHIP_ADMIN));
        users.save(new User("stu", encoder.encode("student123"), "Stu", Role.STUDENT));
        users.save(new User("other", encoder.encode("student123"), "Other", Role.STUDENT));
        ScholarshipProgram p = new ScholarshipProgram("Merit", "Top grades", new BigDecimal("50000"), LocalDate.now().plusDays(10), new BigDecimal("8.00"), new BigDecimal("1000000"));
        p.setAwards(1);
        programId = programs.save(p).getId();
        admin = "Bearer " + jwt.generateToken("admin", "SCHOLARSHIP_ADMIN");
        student = "Bearer " + jwt.generateToken("stu", "STUDENT");
        other = "Bearer " + jwt.generateToken("other", "STUDENT");
    }

    String form(double gpa) {
        return "{\"programId\":" + programId + ",\"gpa\":" + gpa + ",\"annualFamilyIncome\":100000,\"course\":\"B.Tech\",\"yearOfStudy\":2,\"statement\":\"Please\"}";
    }

    long apply(String token, double gpa) throws Exception {
        String json = mvc.perform(post("/api/applications").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(form(gpa)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
    }

    @Test
    void withdrawingWorksWithAndWithoutABodyAndApplyingAgainReusesTheRow() throws Exception {
        long id = apply(student, 9.0);
        mvc.perform(post("/api/applications/" + id + "/withdraw").header("Authorization", other)).andExpect(status().isForbidden());
        mvc.perform(post("/api/applications/" + id + "/withdraw").header("Authorization", admin)).andExpect(status().isForbidden());
        mvc.perform(post("/api/applications/" + id + "/withdraw")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/applications/999999/withdraw").header("Authorization", student)).andExpect(status().isNotFound());
        mvc.perform(post("/api/applications/" + id + "/withdraw").header("Authorization", student).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"" + "x".repeat(301) + "\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/applications/" + id + "/withdraw").header("Authorization", student).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Typo\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("WITHDRAWN")).andExpect(jsonPath("$.withdrawReason").value("Typo"));
        mvc.perform(post("/api/applications/" + id + "/withdraw").header("Authorization", student)).andExpect(status().isConflict());
        mvc.perform(post("/api/applications").header("Authorization", student).contentType(MediaType.APPLICATION_JSON).content(form(9.4)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.id").value(id)).andExpect(jsonPath("$.status").value("SUBMITTED")).andExpect(jsonPath("$.withdrawals").value(1));
    }

    @Test
    void theAwardLimitShowsOnTheListAndRefusesTheSecondApproval() throws Exception {
        long first = apply(student, 9.0);
        long second = apply(other, 9.5);
        mvc.perform(get("/api/programs").header("Authorization", student)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].awards").value(1)).andExpect(jsonPath("$[0].awardsLeft").value(1))
                .andExpect(jsonPath("$[0].myStatus").value("SUBMITTED")).andExpect(jsonPath("$[0].myApplicationId").value(first));
        String reason = "{\"reason\":\"Well deserved\"}";
        mvc.perform(put("/api/admin/applications/" + first + "/approve").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content(reason))
                .andExpect(status().isOk()).andExpect(jsonPath("$.awardedAmount").value(50000)).andExpect(jsonPath("$.belowCriteria").value(false));
        mvc.perform(put("/api/admin/applications/" + second + "/approve").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content(reason))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("All 1 awards")));
        mvc.perform(get("/api/programs").header("Authorization", other)).andExpect(jsonPath("$[0].awardsLeft").value(0));
    }

    @Test
    void lockedCriteriaAndPastDeadlinesAreFieldErrors() throws Exception {
        apply(student, 9.0);
        String base = "\"name\":\"Merit\",\"amount\":50000,\"deadline\":\"" + LocalDate.now().plusDays(10) + "\",\"maxFamilyIncome\":1000000";
        mvc.perform(put("/api/admin/programs/" + programId).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content("{" + base + ",\"minGpa\":9.5}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.minGpa").exists());
        mvc.perform(put("/api/admin/programs/" + programId).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content("{" + base + ",\"minGpa\":8.00,\"awards\":4}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.awards").value(4)).andExpect(jsonPath("$.criteriaLocked").value(true));
        mvc.perform(post("/api/admin/programs").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Old\",\"amount\":100,\"deadline\":\"2020-01-01\",\"minGpa\":5,\"maxFamilyIncome\":100000}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.deadline").exists());
        mvc.perform(post("/api/admin/programs").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Zero\",\"amount\":100,\"deadline\":\"" + LocalDate.now().plusDays(3) + "\",\"minGpa\":5,\"maxFamilyIncome\":100000,\"awards\":0}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.awards").exists());
    }

    @Test
    void listsTakeSortSearchAndPagingParametersAndRejectBadOnes() throws Exception {
        apply(student, 8.5);
        apply(other, 9.5);
        mvc.perform(get("/api/admin/applications?sort=score&page=0&size=1").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].studentUsername").value("other"));
        mvc.perform(get("/api/admin/applications?sort=oldest&status=SUBMITTED&search=merit").header("Authorization", admin))
                .andExpect(jsonPath("$[0].studentUsername").value("stu"));
        mvc.perform(get("/api/admin/applications?sort=random").header("Authorization", admin)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/applications?size=500").header("Authorization", admin)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications/my?page=0&size=5").header("Authorization", student)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/admin/statistics").header("Authorization", admin)).andExpect(jsonPath("$.withdrawn").value(0)).andExpect(jsonPath("$.oldestWaitingAt").exists());
    }
}
