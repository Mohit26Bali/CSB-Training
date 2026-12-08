package com.hackathon.hostel.controller;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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

import com.hackathon.hostel.entity.Role;
import com.hackathon.hostel.entity.Room;
import com.hackathon.hostel.entity.RoomType;
import com.hackathon.hostel.entity.User;
import com.hackathon.hostel.repo.RoomAllocationRepository;
import com.hackathon.hostel.repo.RoomRepository;
import com.hackathon.hostel.repo.RoomRequestRepository;
import com.hackathon.hostel.repo.UserRepository;
import com.hackathon.hostel.security.JwtService;

/** The new endpoints and parameters, through the real security chain. */
@SpringBootTest
@ActiveProfiles("test")
class HostelApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired RoomRepository rooms;
    @Autowired RoomRequestRepository requests;
    @Autowired RoomAllocationRepository allocations;
    @Autowired PasswordEncoder encoder;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String warden;
    String student;
    String other;
    long firstRoom;
    long secondRoom;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        allocations.deleteAll();
        requests.deleteAll();
        rooms.deleteAll();
        users.deleteAll();
        users.save(new User("warden", encoder.encode("admin123"), "Warden", Role.HOSTEL_ADMIN));
        users.save(new User("stu", encoder.encode("student123"), "Stu", Role.STUDENT));
        users.save(new User("other", encoder.encode("student123"), "Other", Role.STUDENT));
        firstRoom = rooms.save(new Room("A-101", 1, RoomType.SINGLE, 1)).getId();
        secondRoom = rooms.save(new Room("A-102", 1, RoomType.DOUBLE, 2)).getId();
        warden = "Bearer " + jwt.generateToken("warden", "HOSTEL_ADMIN");
        student = "Bearer " + jwt.generateToken("stu", "STUDENT");
        other = "Bearer " + jwt.generateToken("other", "STUDENT");
    }

    long ask(String token) throws Exception {
        String json = mvc.perform(post("/api/requests").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
    }

    @Test
    void cancelWithoutABodyAndWithAReasonBothWork() throws Exception {
        long id = ask(student);
        mvc.perform(post("/api/requests/" + id + "/cancel").header("Authorization", student))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED")).andExpect(jsonPath("$.decidedBy").value("stu"));
        long again = ask(student);
        mvc.perform(post("/api/requests/" + again + "/cancel").header("Authorization", student).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Found a flat\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.decisionReason").value("Found a flat"));
    }

    @Test
    void cancelRulesAreTheSameAsDelete() throws Exception {
        long id = ask(student);
        mvc.perform(post("/api/requests/" + id + "/cancel").header("Authorization", other)).andExpect(status().isForbidden());
        mvc.perform(post("/api/requests/" + id + "/cancel").header("Authorization", warden)).andExpect(status().isForbidden());
        mvc.perform(post("/api/requests/" + id + "/cancel")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/requests/999999/cancel").header("Authorization", student)).andExpect(status().isNotFound());
        mvc.perform(post("/api/requests/" + id + "/cancel").header("Authorization", student).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"" + "x".repeat(301) + "\"}")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.reason").exists());
    }

    @Test
    void vacateWorksWithoutABodyAndMoveIsWardenOnly() throws Exception {
        long request = ask(student);
        mvc.perform(put("/api/admin/requests/" + request + "/approve").header("Authorization", warden).contentType(MediaType.APPLICATION_JSON)
                .content("{\"roomId\":" + secondRoom + "}")).andExpect(status().isOk());
        long allocation = allocations.findAll().get(0).getId();
        String move = "{\"roomId\":" + firstRoom + "}";
        mvc.perform(put("/api/admin/allocations/" + allocation + "/move").header("Authorization", student).contentType(MediaType.APPLICATION_JSON).content(move))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/admin/allocations/" + allocation + "/move").header("Authorization", warden).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.roomId").exists());
        mvc.perform(put("/api/admin/allocations/" + allocation + "/move").header("Authorization", warden).contentType(MediaType.APPLICATION_JSON).content(move))
                .andExpect(status().isOk()).andExpect(jsonPath("$.roomNumber").value("A-101")).andExpect(jsonPath("$.movedFrom").value("A-102"));
        mvc.perform(get("/api/allocation/my").header("Authorization", student)).andExpect(jsonPath("$.roomNumber").value("A-101"));
        long now = allocations.findByVacatedAtIsNull().get(0).getId();
        mvc.perform(put("/api/admin/allocations/" + now + "/vacate").header("Authorization", warden))
                .andExpect(status().isOk()).andExpect(jsonPath("$.vacatedBy").value("warden"));
    }

    @Test
    void listsTakeSearchAndPagingParametersAndRejectBadOnes() throws Exception {
        ask(student);
        ask(other);
        mvc.perform(get("/api/admin/requests?status=PENDING&page=0&size=1").header("Authorization", warden))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].studentUsername").value("stu"));
        mvc.perform(get("/api/admin/requests?search=other").header("Authorization", warden))
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].queuePosition").value(2));
        mvc.perform(get("/api/admin/requests?size=500").header("Authorization", warden)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/rooms?open=true&floor=1&page=0&size=1").header("Authorization", warden))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/rooms?page=0&size=1").header("Authorization", student)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/requests/my?page=0&size=5").header("Authorization", student)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/admin/allocations?search=zzz").header("Authorization", warden)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void roomEditWithoutActiveKeepsAClosedRoomClosed() throws Exception {
        String closeIt = "{\"number\":\"A-102\",\"floor\":1,\"type\":\"DOUBLE\",\"capacity\":2,\"active\":false}";
        mvc.perform(put("/api/admin/rooms/" + secondRoom).header("Authorization", warden).contentType(MediaType.APPLICATION_JSON).content(closeIt))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(false));
        String noFlag = "{\"number\":\"A-102\",\"floor\":1,\"type\":\"DOUBLE\",\"capacity\":3}";
        mvc.perform(put("/api/admin/rooms/" + secondRoom).header("Authorization", warden).contentType(MediaType.APPLICATION_JSON).content(noFlag))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(false)).andExpect(jsonPath("$.capacity").value(3));
    }
}
