package com.hackathon.referral.controller;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import com.hackathon.referral.entity.Job;
import com.hackathon.referral.entity.Role;
import com.hackathon.referral.entity.User;
import com.hackathon.referral.repo.JobRepository;
import com.hackathon.referral.repo.ReferralRepository;
import com.hackathon.referral.repo.UserRepository;
import com.hackathon.referral.security.JwtService;
import com.hackathon.referral.security.RequestIdFilter;

@SpringBootTest
@ActiveProfiles("test")
class ReferralApiTest {

    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired JobRepository jobs;
    @Autowired ReferralRepository referrals;
    @Autowired JwtService jwt;

    MockMvc mvc;
    String recruiter;
    String employee;
    long jobId;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean(RequestIdFilter.class)).apply(springSecurity()).build();
        referrals.deleteAll();
        jobs.deleteAll();
        users.deleteAll();
        users.save(new User("rec", "x", "Recruiter", Role.RECRUITER));
        users.save(new User("emp", "x", "Emp", Role.EMPLOYEE));
        Job published = new Job("Java Developer", "Engineering", "Pune", "Build things", List.of("Java"), "rec");
        published.publish();
        jobId = jobs.save(published).getId();
        recruiter = "Bearer " + jwt.generateToken("rec", "RECRUITER");
        employee = "Bearer " + jwt.generateToken("emp", "EMPLOYEE");
    }

    private String body(String extra) {
        return "{\"jobId\":" + jobId + ",\"candidateName\":\"Asha\",\"candidateEmail\":\"a@x.com\"" + extra + "}";
    }

    @Test
    void healthIsPublicAndEveryAnswerCarriesARequestId() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"))
                .andExpect(header().exists("X-Request-Id"));
    }

    @Test
    void consentAndARealPhoneNumberAreRequired() throws Exception {
        for (String extra : new String[] { "", ",\"candidateConsent\":false" }) {
            mvc.perform(post("/api/referrals").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON).content(body(extra)))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.candidateConsent").exists());
        }
        mvc.perform(post("/api/referrals").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content(body(",\"candidateConsent\":true,\"candidatePhone\":\"(((((((\"")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.candidatePhone").exists());
    }

    @Test
    void resumeDetailWithdrawAndTheRoleBoundaries() throws Exception {
        String made = mvc.perform(post("/api/referrals").header("Authorization", employee).contentType(MediaType.APPLICATION_JSON)
                .content(body(",\"candidateConsent\":true"))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = Long.parseLong(made.replaceAll(".*\"id\":(\\d+).*", "$1"));
        String mine = "/api/referrals/" + id;
        String theirs = "/api/recruiter/referrals/" + id;
        mvc.perform(post(mine + "/resume?name=cv.pdf").header("Authorization", employee).contentType(MediaType.APPLICATION_OCTET_STREAM)
                .content("%PDF-1.4 x".getBytes())).andExpect(status().isOk()).andExpect(jsonPath("$.resumeFile").value("cv.pdf"));
        mvc.perform(get(theirs + "/resume").header("Authorization", recruiter)).andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF));
        mvc.perform(get(theirs + "/resume").header("Authorization", employee)).andExpect(status().isForbidden());
        mvc.perform(get(theirs).header("Authorization", employee)).andExpect(status().isForbidden());
        mvc.perform(post(mine + "/withdraw").header("Authorization", recruiter)).andExpect(status().isForbidden());
        mvc.perform(put(theirs + "/status").header("Authorization", recruiter).contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"SCREENING\",\"privateNote\":\"hush\"}")).andExpect(status().isOk());
        mvc.perform(get(mine).header("Authorization", employee)).andExpect(status().isOk())
                .andExpect(jsonPath("$.referral.number").value("REF-" + (1000 + id))).andExpect(jsonPath("$.events[1].privateNote").doesNotExist());
        mvc.perform(get(theirs).header("Authorization", recruiter)).andExpect(jsonPath("$.events[1].privateNote").value("hush"));
        mvc.perform(post(mine + "/withdraw").header("Authorization", employee)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WITHDRAWN"));
        mvc.perform(get("/api/referrals/999999").header("Authorization", employee)).andExpect(status().isNotFound());
    }
}
