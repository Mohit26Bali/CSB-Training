package com.hackathon.maintenance.controller;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import com.hackathon.maintenance.entity.Category;
import com.hackathon.maintenance.entity.Role;
import com.hackathon.maintenance.entity.Technician;
import com.hackathon.maintenance.entity.User;
import com.hackathon.maintenance.repo.MaintenanceRequestRepository;
import com.hackathon.maintenance.repo.RequestEventRepository;
import com.hackathon.maintenance.repo.TechnicianRepository;
import com.hackathon.maintenance.repo.UserRepository;
import com.hackathon.maintenance.security.JwtService;
import com.hackathon.maintenance.security.RequestIdFilter;

/** The new endpoints over HTTP: who may call them, what they return, and how bad input is answered. */
@SpringBootTest
@ActiveProfiles("test")
class HardeningApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired MaintenanceRequestRepository requests;
    @Autowired RequestEventRepository events;
    @Autowired TechnicianRepository technicians;
    @Autowired PasswordEncoder encoder;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String manager;
    String resident;
    String other;
    long plumberId;
    long electricianId;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(RequestIdFilter.class)).apply(springSecurity()).build();
        events.deleteAll();
        requests.deleteAll();
        technicians.deleteAll();
        users.deleteAll();
        users.save(new User("mgr", encoder.encode("manager123"), "Manager", Role.FACILITY_MANAGER));
        users.save(new User("res", encoder.encode("resident123"), "Res", Role.RESIDENT));
        users.save(new User("other", encoder.encode("resident123"), "Other", Role.RESIDENT));
        plumberId = technicians.save(new Technician("Ramesh", Category.PLUMBING, null)).getId();
        electricianId = technicians.save(new Technician("Suresh", Category.ELECTRICAL, null)).getId();
        manager = "Bearer " + jwt.generateToken("mgr", "FACILITY_MANAGER");
        resident = "Bearer " + jwt.generateToken("res", "RESIDENT");
        other = "Bearer " + jwt.generateToken("other", "RESIDENT");
    }

    private long idOf(String json) {
        return Long.parseLong(json.replaceAll(".*?\"id\":(\\d+).*", "$1"));
    }

    private long raise(String token, String category, String location, String priority) throws Exception {
        return idOf(mvc.perform(post("/api/requests").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"category\":\"" + category + "\",\"description\":\"It is broken\",\"location\":\"" + location + "\",\"priority\":\"" + priority + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    }

    private MockHttpServletRequestBuilder withBody(MockHttpServletRequestBuilder b, String token, String body) {
        return b.header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private void assign(long id, long technicianId, String extra) throws Exception {
        mvc.perform(withBody(put("/api/manager/requests/" + id + "/assign"), manager, "{\"technicianId\":" + technicianId + extra + "}")).andExpect(status().isOk());
    }

    private void toResolved(long id) throws Exception {
        assign(id, plumberId, "");
        mvc.perform(withBody(put("/api/manager/requests/" + id + "/status"), manager, "{\"status\":\"IN_PROGRESS\"}")).andExpect(status().isOk());
        mvc.perform(withBody(put("/api/manager/requests/" + id + "/status"), manager, "{\"status\":\"RESOLVED\",\"notes\":\"Fixed\"}")).andExpect(status().isOk());
    }

    // ---------- health and request id ----------

    @Test
    void healthIsPublicAndRevealsNothingElse() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP")).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void everyResponseCarriesARequestId() throws Exception {
        mvc.perform(get("/api/health")).andExpect(header().exists("X-Request-Id"));
        mvc.perform(get("/api/requests/my")).andExpect(status().isUnauthorized()).andExpect(header().exists("X-Request-Id"));
        mvc.perform(get("/api/health").header("X-Request-Id", "trace-12345678")).andExpect(header().string("X-Request-Id", "trace-12345678"));
        mvc.perform(get("/api/health").header("X-Request-Id", "bad id with spaces\"")).andExpect(header().string("X-Request-Id", not(containsString(" "))));
    }

    // ---------- resident actions ----------

    @Test
    void aResidentCancelsOwnRequestWithOrWithoutAReason() throws Exception {
        long a = raise(resident, "GARDEN", "Lawn", "LOW");
        mvc.perform(withBody(post("/api/requests/" + a + "/cancel"), resident, "{\"reason\":\"Raised by mistake\"}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED")).andExpect(jsonPath("$.residentActions.length()").value(0));
        long b = raise(resident, "GARDEN", "Lawn 2", "LOW");
        mvc.perform(post("/api/requests/" + b + "/cancel").header("Authorization", resident)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        mvc.perform(post("/api/requests/" + b + "/cancel").header("Authorization", resident)).andExpect(status().isConflict());
    }

    @Test
    void theResidentActionsAreForTheOwnerOnly() throws Exception {
        long a = raise(resident, "GARDEN", "Lawn", "LOW");
        mvc.perform(post("/api/requests/" + a + "/cancel").header("Authorization", other)).andExpect(status().isForbidden());
        mvc.perform(withBody(post("/api/requests/" + a + "/notes"), other, "{\"text\":\"hi\"}")).andExpect(status().isForbidden());
        mvc.perform(post("/api/requests/" + a + "/confirm").header("Authorization", other)).andExpect(status().isForbidden());
        mvc.perform(post("/api/requests/" + a + "/cancel").header("Authorization", manager)).andExpect(status().isForbidden());
        mvc.perform(post("/api/requests/" + a + "/cancel")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/requests/" + a + "/events").header("Authorization", other)).andExpect(status().isForbidden());
        mvc.perform(post("/api/requests/999999/cancel").header("Authorization", resident)).andExpect(status().isNotFound());
    }

    @Test
    void notesAreValidated() throws Exception {
        long a = raise(resident, "GARDEN", "Lawn", "LOW");
        mvc.perform(withBody(post("/api/requests/" + a + "/notes"), resident, "{}")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.text").value("Write the note"));
        mvc.perform(withBody(post("/api/requests/" + a + "/notes"), resident, "{\"text\":\"" + "x".repeat(1001) + "\"}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.text").exists());
        mvc.perform(withBody(post("/api/requests/" + a + "/notes"), resident, "{\"text\":\"The noise is worse at night\"}")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.residentActions[1]").value("NOTE"));
        mvc.perform(get("/api/requests/" + a + "/events").header("Authorization", resident)).andExpect(jsonPath("$[1].type").value("NOTE"))
                .andExpect(jsonPath("$[1].note").value("The noise is worse at night"));
    }

    @Test
    void confirmAndReopenWorkOverHttp() throws Exception {
        long a = raise(resident, "PLUMBING", "A", "HIGH");
        mvc.perform(post("/api/requests/" + a + "/confirm").header("Authorization", resident)).andExpect(status().isConflict());
        toResolved(a);
        mvc.perform(get("/api/requests/" + a).header("Authorization", resident)).andExpect(jsonPath("$.residentActions[0]").value("CONFIRM"))
                .andExpect(jsonPath("$.residentActions[1]").value("REOPEN"));
        mvc.perform(withBody(post("/api/requests/" + a + "/reopen"), resident, "{}")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.reason").exists());
        mvc.perform(post("/api/requests/" + a + "/reopen").header("Authorization", resident)).andExpect(status().isBadRequest());
        mvc.perform(withBody(post("/api/requests/" + a + "/reopen"), resident, "{\"reason\":\"The leak is back\"}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS")).andExpect(jsonPath("$.reopenCount").value(1));
        mvc.perform(resolveAgain(a)).andExpect(status().isOk());
        mvc.perform(post("/api/requests/" + a + "/confirm").header("Authorization", resident)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CLOSED"));
    }

    private MockHttpServletRequestBuilder resolveAgain(long id) {
        return withBody(put("/api/manager/requests/" + id + "/status"), manager, "{\"status\":\"RESOLVED\",\"notes\":\"Fixed again\"}");
    }

    @Test
    void similarRequestsAreReportedWithoutNamingAnyone() throws Exception {
        raise(resident, "LIFT", "Block B lift", "HIGH");
        mvc.perform(get("/api/requests/similar?category=LIFT&location=block b lift").header("Authorization", other)).andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(1)).andExpect(jsonPath("$.items[0].number").exists())
                .andExpect(jsonPath("$.items[0].residentName").doesNotExist()).andExpect(jsonPath("$.items[0].residentUsername").doesNotExist());
        mvc.perform(get("/api/requests/similar").header("Authorization", other)).andExpect(jsonPath("$.count").value(0));
        mvc.perform(get("/api/requests/similar?category=LIFT&location=x").header("Authorization", manager)).andExpect(status().isForbidden());
        // reporting it again says it was already reported, and still creates the request
        mvc.perform(withBody(post("/api/requests"), other, "{\"category\":\"LIFT\",\"description\":\"d\",\"location\":\"Block B lift\",\"priority\":\"HIGH\"}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.similarOpen").value(1));
    }

    // ---------- manager ----------

    @Test
    void aTradeMismatchIsAConflictUntilConfirmed() throws Exception {
        long a = raise(resident, "LIFT", "Block B", "HIGH");
        mvc.perform(withBody(put("/api/manager/requests/" + a + "/assign"), manager, "{\"technicianId\":" + electricianId + "}")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(containsString("Confirm to assign anyway")));
        mvc.perform(withBody(put("/api/manager/requests/" + a + "/assign"), manager, "{\"technicianId\":" + electricianId + ",\"allowTradeMismatch\":false}"))
                .andExpect(status().isConflict());
        mvc.perform(withBody(put("/api/manager/requests/" + a + "/assign"), manager, "{\"technicianId\":" + electricianId + ",\"allowTradeMismatch\":true}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tradeMismatch").value(true)).andExpect(jsonPath("$.status").value("ASSIGNED"));
        // the resident does not see that note
        mvc.perform(get("/api/requests/" + a).header("Authorization", resident)).andExpect(jsonPath("$.tradeMismatch").value(false));
    }

    @Test
    void theQueueTakesPagingSortAndFilterParameters() throws Exception {
        for (int i = 0; i < 5; i++) {
            raise(resident, "PLUMBING", "Flat " + i, "LOW");
        }
        mvc.perform(get("/api/manager/requests").header("Authorization", manager)).andExpect(jsonPath("$", hasSize(5)));
        mvc.perform(get("/api/manager/requests?page=0&size=2").header("Authorization", manager)).andExpect(jsonPath("$", hasSize(2)));
        mvc.perform(get("/api/manager/requests?page=2&size=2").header("Authorization", manager)).andExpect(jsonPath("$", hasSize(1)));
        mvc.perform(get("/api/manager/requests?size=0").header("Authorization", manager)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.size").exists());
        mvc.perform(get("/api/manager/requests?size=101").header("Authorization", manager)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/manager/requests?sort=random").header("Authorization", manager)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.sort").exists());
        mvc.perform(get("/api/manager/requests?aging=ancient").header("Authorization", manager)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/manager/requests?active=true&priority=LOW&category=PLUMBING&search=flat 3").header("Authorization", manager)).andExpect(jsonPath("$", hasSize(1)));
        mvc.perform(get("/api/manager/requests?overdue=true").header("Authorization", manager)).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/api/requests/my?page=0&size=3").header("Authorization", resident)).andExpect(jsonPath("$", hasSize(3)));
        mvc.perform(get("/api/requests/my?size=500").header("Authorization", resident)).andExpect(status().isBadRequest());
    }

    @Test
    void theTabCountsAndTheDashboardCarryTheNewFigures() throws Exception {
        long a = raise(resident, "GARDEN", "Lawn", "LOW");
        raise(resident, "GARDEN", "Lawn 2", "LOW");
        mvc.perform(post("/api/requests/" + a + "/cancel").header("Authorization", resident)).andExpect(status().isOk());
        mvc.perform(get("/api/manager/requests/counts").header("Authorization", manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.byStatus.OPEN").value(1)).andExpect(jsonPath("$.byStatus.CANCELLED").value(1)).andExpect(jsonPath("$.byStatus.CLOSED").value(0))
                .andExpect(jsonPath("$.needsAttention").value(1)).andExpect(jsonPath("$.overdue").value(0));
        mvc.perform(get("/api/manager/requests/counts").header("Authorization", resident)).andExpect(status().isForbidden());
        mvc.perform(get("/api/manager/dashboard").header("Authorization", manager)).andExpect(jsonPath("$.cancelled").value(1)).andExpect(jsonPath("$.overdue").value(0));
        mvc.perform(get("/api/requests/meta").header("Authorization", resident)).andExpect(jsonPath("$.statuses[5]").value("CANCELLED"))
                .andExpect(jsonPath("$.targetHours.EMERGENCY").value(4)).andExpect(jsonPath("$.targetHours.LOW").value(168)).andExpect(jsonPath("$.reopenDays").value(7));
    }

    @Test
    void duplicatesAreLinkedByManagersOnly() throws Exception {
        long a = raise(resident, "LIFT", "Block B", "HIGH");
        long b = raise(other, "LIFT", "Block B", "HIGH");
        mvc.perform(put("/api/manager/requests/" + b + "/duplicate-of/" + a).header("Authorization", resident)).andExpect(status().isForbidden());
        mvc.perform(put("/api/manager/requests/" + b + "/duplicate-of/" + b).header("Authorization", manager)).andExpect(status().isBadRequest());
        mvc.perform(put("/api/manager/requests/" + b + "/duplicate-of/" + a).header("Authorization", manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED")).andExpect(jsonPath("$.duplicateOf").value(containsString("MR-")));
        mvc.perform(get("/api/requests/" + a).header("Authorization", manager)).andExpect(jsonPath("$.reports").value(2));
        mvc.perform(put("/api/manager/requests/" + b + "/duplicate-of/" + a).header("Authorization", manager)).andExpect(status().isConflict());
    }

    @Test
    void managerNotesCanBeInternalAndResidentsNeverSeeThem() throws Exception {
        long a = raise(resident, "GARDEN", "Lawn", "LOW");
        mvc.perform(withBody(post("/api/manager/requests/" + a + "/notes"), manager, "{\"text\":\"Vendor invoice pending\",\"internal\":true}")).andExpect(status().isCreated());
        mvc.perform(withBody(post("/api/manager/requests/" + a + "/notes"), manager, "{\"text\":\"We will call you\"}")).andExpect(status().isCreated());
        mvc.perform(withBody(post("/api/manager/requests/" + a + "/notes"), manager, "{}")).andExpect(status().isBadRequest());
        mvc.perform(withBody(post("/api/manager/requests/" + a + "/notes"), resident, "{\"text\":\"x\"}")).andExpect(status().isForbidden());
        mvc.perform(get("/api/requests/" + a + "/events").header("Authorization", resident)).andExpect(jsonPath("$[?(@.internal == true)]").isEmpty())
                .andExpect(jsonPath("$[?(@.note == 'We will call you')]").isNotEmpty());
        mvc.perform(get("/api/requests/" + a + "/events").header("Authorization", manager)).andExpect(jsonPath("$[?(@.internal == true)]").isNotEmpty());
    }

    @Test
    void techniciansCanBeEditedOverHttp() throws Exception {
        mvc.perform(withBody(put("/api/manager/technicians/" + plumberId), manager, "{\"name\":\"Ramesh Pillai\",\"trade\":\"PLUMBING\",\"phone\":\"+91 98450 11201\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Ramesh Pillai")).andExpect(jsonPath("$.phone").value("+91 98450 11201"));
        mvc.perform(withBody(put("/api/manager/technicians/" + plumberId), manager, "{\"name\":\"suresh\",\"trade\":\"PLUMBING\"}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.name").exists());
        mvc.perform(withBody(put("/api/manager/technicians/" + plumberId), manager, "{\"name\":\"X\",\"trade\":\"PLUMBING\",\"phone\":\"abc\"}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.phone").exists());
        mvc.perform(withBody(put("/api/manager/technicians/" + plumberId), resident, "{\"name\":\"X\",\"trade\":\"PLUMBING\"}")).andExpect(status().isForbidden());
        mvc.perform(withBody(put("/api/manager/technicians/999999"), manager, "{\"name\":\"X\",\"trade\":\"PLUMBING\"}")).andExpect(status().isNotFound());
    }

    @Test
    void makingATechnicianUnavailableIsRefusedWhileTheyHoldAJob() throws Exception {
        long a = raise(resident, "PLUMBING", "A", "LOW");
        assign(a, plumberId, "");
        mvc.perform(put("/api/manager/technicians/" + plumberId + "/active?value=false").header("Authorization", manager)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("still has 1 active job")));
        mvc.perform(put("/api/manager/technicians/" + electricianId + "/active?value=false").header("Authorization", manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
    }
}
