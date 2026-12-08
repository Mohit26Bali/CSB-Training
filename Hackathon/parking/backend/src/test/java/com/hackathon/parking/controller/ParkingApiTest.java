package com.hackathon.parking.controller;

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

import com.hackathon.parking.entity.ParkingSlot;
import com.hackathon.parking.entity.Role;
import com.hackathon.parking.entity.SlotStatus;
import com.hackathon.parking.entity.User;
import com.hackathon.parking.repo.ParkingAllocationRepository;
import com.hackathon.parking.repo.ParkingRequestRepository;
import com.hackathon.parking.repo.SlotRepository;
import com.hackathon.parking.repo.UserRepository;
import com.hackathon.parking.security.JwtService;

/** The new endpoints and parameters, through the real security chain. */
@SpringBootTest
@ActiveProfiles("test")
class ParkingApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired SlotRepository slots;
    @Autowired ParkingRequestRepository requests;
    @Autowired ParkingAllocationRepository allocations;
    @Autowired PasswordEncoder encoder;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String admin;
    String employee;
    String other;
    long first;
    long second;
    long reserved;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        allocations.deleteAll();
        requests.deleteAll();
        slots.deleteAll();
        users.deleteAll();
        users.save(new User("adm", encoder.encode("admin123"), "Admin", Role.PARKING_ADMIN));
        users.save(new User("emp", encoder.encode("employee123"), "Emp", Role.EMPLOYEE));
        users.save(new User("other", encoder.encode("employee123"), "Other", Role.EMPLOYEE));
        first = slots.save(new ParkingSlot("F1-01", 1, SlotStatus.AVAILABLE)).getId();
        second = slots.save(new ParkingSlot("F1-02", 1, SlotStatus.AVAILABLE)).getId();
        reserved = slots.save(new ParkingSlot("F1-03", 1, SlotStatus.RESERVED)).getId();
        admin = "Bearer " + jwt.generateToken("adm", "PARKING_ADMIN");
        employee = "Bearer " + jwt.generateToken("emp", "EMPLOYEE");
        other = "Bearer " + jwt.generateToken("other", "EMPLOYEE");
    }

    long ask(String token, String vehicle) throws Exception {
        String json = mvc.perform(post("/api/parking/requests").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"vehicleNumber\":\"" + vehicle + "\"}")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
    }

    @Test
    void cancelWithoutABodyAndWithAReasonBothWork() throws Exception {
        long id = ask(employee, "MH12AB1234");
        mvc.perform(post("/api/parking/requests/" + id + "/cancel").header("Authorization", employee))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED")).andExpect(jsonPath("$.decidedBy").value("emp"));
        long again = ask(employee, "MH12AB1234");
        mvc.perform(post("/api/parking/requests/" + again + "/cancel").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Taking the bus\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.decisionReason").value("Taking the bus"));
    }

    @Test
    void cancelRulesAreTheSameAsDelete() throws Exception {
        long id = ask(employee, "MH12AB1234");
        mvc.perform(post("/api/parking/requests/" + id + "/cancel").header("Authorization", other)).andExpect(status().isForbidden());
        mvc.perform(post("/api/parking/requests/" + id + "/cancel").header("Authorization", admin)).andExpect(status().isForbidden());
        mvc.perform(post("/api/parking/requests/" + id + "/cancel")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/parking/requests/999999/cancel").header("Authorization", employee)).andExpect(status().isNotFound());
        mvc.perform(post("/api/parking/requests/" + id + "/cancel").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"" + "x".repeat(301) + "\"}")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.reason").exists());
    }

    @Test
    void aSecondRequestForTheSameVehicleIsRefusedWithAMessage() throws Exception {
        ask(employee, "MH12AB1234");
        mvc.perform(post("/api/parking/requests").header("Authorization", other).contentType(MediaType.APPLICATION_JSON)
                .content("{\"vehicleNumber\":\"mh12 ab1234\"}")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("another employee's pending request")));
        mvc.perform(post("/api/parking/requests").header("Authorization", other).contentType(MediaType.APPLICATION_JSON)
                .content("{\"vehicleNumber\":\"MH14CD5678\",\"preferredFloor\":7}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.preferredFloor").exists());
    }

    @Test
    void reservedBaysNeedTheFlagAndMoveAndReleaseWork() throws Exception {
        long request = ask(employee, "MH12AB1234");
        String approve = "/api/admin/requests/" + request + "/approve";
        mvc.perform(put(approve).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content("{\"slotId\":" + reserved + "}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put(approve).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content("{\"slotId\":" + reserved + ",\"allowReserved\":true}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.slotReserved").value(true));
        long allocation = allocations.findAll().get(0).getId();
        String move = "{\"slotId\":" + first + "}";
        mvc.perform(put("/api/admin/allocations/" + allocation + "/move").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON).content(move))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/admin/allocations/" + allocation + "/move").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.slotId").exists());
        mvc.perform(put("/api/admin/allocations/" + allocation + "/move").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content(move))
                .andExpect(status().isOk()).andExpect(jsonPath("$.slotCode").value("F1-01")).andExpect(jsonPath("$.movedFrom").value("F1-03"));
        mvc.perform(get("/api/parking/allocation/my").header("Authorization", employee)).andExpect(jsonPath("$.slotCode").value("F1-01"));
        mvc.perform(get("/api/parking/allocations/my").header("Authorization", employee))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2)).andExpect(jsonPath("$[0].slotCode").value("F1-01"));
        mvc.perform(get("/api/parking/allocations/my").header("Authorization", admin)).andExpect(status().isForbidden());
        long now = allocations.findByReleasedAtIsNull().get(0).getId();
        mvc.perform(put("/api/admin/allocations/" + now + "/release").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.releasedBy").value("adm"));
    }

    @Test
    void listsTakeSearchAndPagingParametersAndRejectBadOnes() throws Exception {
        ask(employee, "MH12AB1234");
        ask(other, "MH14CD5678");
        mvc.perform(get("/api/admin/requests?status=PENDING&page=0&size=1").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].employeeUsername").value("emp"));
        mvc.perform(get("/api/admin/requests?search=mh14").header("Authorization", admin))
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].queuePosition").value(2));
        mvc.perform(get("/api/admin/requests?size=500").header("Authorization", admin)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/slots?status=reserved&search=f1&page=0&size=5").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/slots?page=0&size=1").header("Authorization", employee)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/parking/requests/my?page=0&size=5").header("Authorization", employee)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/admin/allocations?search=zzz").header("Authorization", admin)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void anOccupiedSlotRefusesAFloorChangeThroughTheApi() throws Exception {
        long request = ask(employee, "MH12AB1234");
        mvc.perform(put("/api/admin/requests/" + request + "/approve").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"slotId\":" + first + "}")).andExpect(status().isOk());
        mvc.perform(put("/api/admin/slots/" + first).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\":\"F1-01\",\"floor\":2}")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.floor").exists());
        mvc.perform(put("/api/admin/slots/" + first).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\":\"F1-01\",\"floor\":1}")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("AVAILABLE"));
    }
}
