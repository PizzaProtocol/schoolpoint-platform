package ru.ildar.schoolpoint.media.controller.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.audit.filter.AuditContextFilter;
import ru.ildar.schoolpoint.audit.service.AuditAttemptContext;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.education.context.EducationSystemLookupService;
import ru.ildar.schoolpoint.media.application.dto.ForceDeleteMediaAssetRequest;
import ru.ildar.schoolpoint.media.application.service.AdminMediaAssetDeletionRecoveryService;
import ru.ildar.schoolpoint.media.application.service.AdminMediaAssetDeletionService;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc(addFilters = false)
@Import(ErrorCodeHttpStatusResolver.class)
@DisplayName("AdminMediaAssetDeletionController REST contract")
class AdminMediaAssetDeletionControllerTest {

    @Autowired
    MockMvc mvc;
    @Autowired
    ObjectMapper mapper;

    @MockBean
    AuditContextFilter auditContextFilter;
    @MockBean
    AdminMediaAssetDeletionService adminService;
    @MockBean
    AdminMediaAssetDeletionRecoveryService adminRecoveryService;
    @MockBean
    AuditFailureHandler auditFailureHandler;
    @MockBean
    AuthorizationDiagnosticService authorizationDiagnosticService;
    @MockBean
    AuditAttemptContext auditAttemptContext;

    @MockBean
    EducationSystemLookupService educationSystemLookupService;

    private CurrentUser admin() {
        return new CurrentUser(1L, "admin", false, "Admin", java.util.List.of("ROLE_ADMIN"));
    }

    private void setAdminSecurityContext() {
        SecurityContextHolder.clearContext();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        new CurrentUser(1L, "admin", false, "Admin", List.of("ROLE_ADMIN")),
                        null,
                        List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"))
                )
        );
    }

    @Test
    @DisplayName("POST force-delete returns 202 Accepted")
    @WithMockUser(roles = "ADMIN")
    void forceDeleteSuccess() throws Exception {
        setAdminSecurityContext();
        var job = new MediaAssetDeletionJobEntity(10L, "key.pdf", null, "REASON", "comment", "admin", null);
        when(adminService.requestDeletion(anyLong(), any(), any(), any(), any())).thenReturn(job);

        mvc.perform(post("/api/v1/admin/media-assets/10/force-delete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new ForceDeleteMediaAssetRequest("REASON", "comment"))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.jobId").exists());
    }

    @Test
    @DisplayName("Validation: blank reason => 400")
    @WithMockUser(roles = "ADMIN")
    void validationBlankReason() throws Exception {
        setAdminSecurityContext();
        mvc.perform(post("/api/v1/admin/media-assets/10/force-delete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new ForceDeleteMediaAssetRequest("", null))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Validation: OTHER without comment => 400")
    @WithMockUser(roles = "ADMIN")
    void validationOtherWithoutComment() throws Exception {
        setAdminSecurityContext();
        mvc.perform(post("/api/v1/admin/media-assets/10/force-delete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new ForceDeleteMediaAssetRequest("OTHER", ""))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Conflict: active job => 409")
    @WithMockUser(roles = "ADMIN")
    void conflictActiveJob() throws Exception {
        setAdminSecurityContext();
        when(adminService.requestDeletion(anyLong(), any(), any(), any(), any()))
                .thenThrow(new ru.ildar.schoolpoint.media.domain.model.DeletionJobAlreadyActiveException("Active"));

        mvc.perform(post("/api/v1/admin/media-assets/10/force-delete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new ForceDeleteMediaAssetRequest("R", null))))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Retry succeeds => 200")
    @WithMockUser(roles = "ADMIN")
    void retrySuccess() throws Exception {
        setAdminSecurityContext();
        var job = new MediaAssetDeletionJobEntity(5L, "k", null, "R", null, "a", null);
        when(adminRecoveryService.retryFailedJob(any(), any())).thenReturn(job);
        mvc.perform(post("/api/v1/admin/media-assets/deletion-jobs/" + job.getId() + "/retry"))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Resume succeeds => 200")
    @WithMockUser(roles = "ADMIN")
    void resumeSuccess() throws Exception {
        setAdminSecurityContext();
        var job = new MediaAssetDeletionJobEntity(6L, "k", null, "R", null, "a", null);
        when(adminRecoveryService.resumeBlockedJob(any(), any())).thenReturn(job);
        mvc.perform(post("/api/v1/admin/media-assets/deletion-jobs/" + job.getId() + "/resume"))
                .andExpect(status().isOk());
    }
}