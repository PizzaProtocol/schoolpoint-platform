package ru.ildar.schoolpoint.context.controller;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.context.TenantContextData;
import ru.ildar.schoolpoint.context.dto.UserContextResponse;
import ru.ildar.schoolpoint.context.service.ContextService;

import java.util.UUID;

import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc(addFilters = false)
@WebMvcTest(controllers = ContextController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = ru.ildar.schoolpoint.config.SecurityConfig.class))
@DisplayName("ContextController MVC")
class ContextControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ContextService contextService;

    private static TenantContextData tenantData() {
        return new TenantContextData(1L, "SCHOOL1", "School One");
    }

    private static SchoolContextData schoolData() {
        return new SchoolContextData(1L, "Main School", UUID.randomUUID(), 1L);
    }

    @Nested
    @DisplayName("GET /api/v1/context")
    class GetContext {

        @Test
        @DisplayName("returns tenant and school when both are present")
        void bothPresent() throws Exception {
            var response = new UserContextResponse(tenantData(), schoolData());
            given(contextService.getContext()).willReturn(response);

            mockMvc.perform(get("/api/v1/context"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.tenant").exists())
                    .andExpect(jsonPath("$.tenant.id").value(1))
                    .andExpect(jsonPath("$.tenant.code").value("SCHOOL1"))
                    .andExpect(jsonPath("$.tenant.name").value("School One"))
                    .andExpect(jsonPath("$.school").exists())
                    .andExpect(jsonPath("$.school.id").value(1))
                    .andExpect(jsonPath("$.school.name").value("Main School"));

            verify(contextService).getContext();
            verifyNoMoreInteractions(contextService);
        }

        @Test
        @DisplayName("returns tenant with school=null when only tenant exists")
        void onlyTenant() throws Exception {
            var response = new UserContextResponse(tenantData(), null);
            given(contextService.getContext()).willReturn(response);

            mockMvc.perform(get("/api/v1/context"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.tenant").exists())
                    .andExpect(jsonPath("$.tenant.id").value(1))
                    .andExpect(jsonPath("$.tenant.code").value("SCHOOL1"))
                    .andExpect(jsonPath("$.tenant.name").value("School One"))
                    .andExpect(jsonPath("$.school").doesNotExist());

            verify(contextService).getContext();
            verifyNoMoreInteractions(contextService);
        }

        @Test
        @DisplayName("returns school with tenant=null when only school exists")
        void onlySchool() throws Exception {
            var response = new UserContextResponse(null, schoolData());
            given(contextService.getContext()).willReturn(response);

            mockMvc.perform(get("/api/v1/context"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.tenant").doesNotExist())
                    .andExpect(jsonPath("$.school").exists())
                    .andExpect(jsonPath("$.school.id").value(1))
                    .andExpect(jsonPath("$.school.name").value("Main School"));

            verify(contextService).getContext();
            verifyNoMoreInteractions(contextService);
        }

        @Test
        @DisplayName("returns tenant=null and school=null when no context exists")
        void noContext() throws Exception {
            var response = new UserContextResponse(null, null);
            given(contextService.getContext()).willReturn(response);

            mockMvc.perform(get("/api/v1/context"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.tenant").doesNotExist())
                    .andExpect(jsonPath("$.school").doesNotExist());

            verify(contextService).getContext();
            verifyNoMoreInteractions(contextService);
        }
    }
}
