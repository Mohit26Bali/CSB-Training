package com.hackathon.enrollment.controller;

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

import com.hackathon.enrollment.entity.Course;
import com.hackathon.enrollment.entity.Role;
import com.hackathon.enrollment.entity.User;
import com.hackathon.enrollment.repo.CourseRepository;
import com.hackathon.enrollment.repo.EnrollmentEventRepository;
import com.hackathon.enrollment.repo.EnrollmentRepository;
import com.hackathon.enrollment.repo.UserRepository;
import com.hackathon.enrollment.security.JwtService;
import com.hackathon.enrollment.security.RequestIdFilter;

/** The new endpoints over HTTP: who may call them, what they answer, and the health and request-id additions. */
@SpringBootTest
@ActiveProfiles("test")
class NewEndpointsTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired CourseRepository courses;
    @Autowired EnrollmentRepository enrollments;
    @Autowired EnrollmentEventRepository events;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String admin;
    String employee;
    long courseId;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(RequestIdFilter.class)).apply(springSecurity()).build();
        events.deleteAll();
        enrollments.deleteAll();
        courses.deleteAll();
        users.deleteAll();
        users.save(new User("admin", "x", "Admin", Role.ADMIN));
        users.save(new User("emp", "x", "Emp", Role.EMPLOYEE));
        courseId = courses.save(new Course("Java", "d", "Cat", 1)).getId();
        admin = "Bearer " + jwt.generateToken("admin", "ADMIN");
        employee = "Bearer " + jwt.generateToken("emp", "EMPLOYEE");
    }

    @Test
    void healthIsPublicAndResponsesCarryARequestId() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP")).andExpect(header().exists("X-Request-Id"));
    }

    @Test
    void anEmployeeCannotUseTheNewAdminMoves() throws Exception {
        mvc.perform(post("/api/admin/enrollments").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"courseId\":" + courseId + ",\"username\":\"emp\"}")).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/courses/" + courseId + "/roster").header("Authorization", employee)).andExpect(status().isForbidden());
        mvc.perform(put("/api/admin/enrollments/1/remove").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"x\"}")).andExpect(status().isForbidden());
    }

    @Test
    void enrolRosterReasonAndHistoryOverHttp() throws Exception {
        String json = mvc.perform(post("/api/admin/enrollments").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"courseId\":" + courseId + ",\"username\":\"emp\"}")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("APPROVED")).andReturn().getResponse().getContentAsString();
        long id = Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
        mvc.perform(get("/api/admin/courses/" + courseId + "/roster").header("Authorization", admin)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(put("/api/admin/enrollments/" + id + "/remove").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.reason").value("Give a reason"));
        mvc.perform(put("/api/admin/enrollments/" + id + "/completion").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"completed\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("COMPLETED"));
        mvc.perform(get("/api/enrollments/" + id + "/history").header("Authorization", employee)).andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get("/api/admin/enrollments?status=COMPLETED&page=0&size=5").header("Authorization", admin)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/enrollments/my?page=0&size=1").header("Authorization", employee)).andExpect(jsonPath("$.length()").value(1));
    }
}
