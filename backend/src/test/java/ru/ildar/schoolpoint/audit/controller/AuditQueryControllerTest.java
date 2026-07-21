package ru.ildar.schoolpoint.audit.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.domain.Page;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.audit.service.AuditEventChainService;
import ru.ildar.schoolpoint.audit.service.AuditExportService;
import ru.ildar.schoolpoint.audit.service.AuditQueryService;
import ru.ildar.schoolpoint.audit.service.AuditTimelineService;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AuditQueryController.class)
class AuditQueryControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private AuditQueryService auditQueryService;
    @MockBean
    private AuditTimelineService auditTimelineService;
    @MockBean
    private AuditEventChainService auditEventChainService;
    @MockBean
    private AuditExportService auditExportService;

    @Test
    @WithMockUser(roles = "SYSTEM_ADMIN")
    void systemAdminCanAccess() throws Exception {
        when(auditQueryService.findEvents(any(), any())).thenReturn(Page.empty());

        mockMvc.perform(get("/api/v1/admin/audit/events"))
            .andExpect(status().isOk());
    }
}
