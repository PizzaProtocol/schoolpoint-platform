package ru.ildar.schoolpoint.education.context;

import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.io.PrintWriter;
import java.io.StringWriter;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class EducationContextFilterTest {

    @Mock
    private EducationSystemLookupService lookupService;

    @Mock
    private HttpServletRequest request;

    @Mock
    private HttpServletResponse response;

    @Mock
    private FilterChain chain;

    @Captor
    private ArgumentCaptor<EducationContextData> dataCaptor;

    private EducationContextFilter filter;

    @BeforeEach
    void setUp() {
        filter = new EducationContextFilter(lookupService);
    }

    @Test
    void shouldProceedWhenHeaderIsAbsent() throws Exception {
        given(request.getHeader(EducationHttpHeaders.X_EDUCATION_SYSTEM)).willReturn(null);

        filter.doFilterInternal(request, response, chain);

        verify(chain).doFilter(request, response);
        verify(request, never()).setAttribute(any(), any());
    }

    @Test
    void shouldProceedWhenHeaderIsBlank() throws Exception {
        given(request.getHeader(EducationHttpHeaders.X_EDUCATION_SYSTEM)).willReturn("   ");

        filter.doFilterInternal(request, response, chain);

        verify(chain).doFilter(request, response);
        verify(request, never()).setAttribute(any(), any());
    }

    @Test
    void shouldStoreInRequestAttributeWhenHeaderIsValid() throws Exception {
        given(request.getHeader(EducationHttpHeaders.X_EDUCATION_SYSTEM)).willReturn("RUSSIA");
        var data = new EducationContextData(1L, "RUSSIA", "Russia");
        given(lookupService.lookupByCode("RUSSIA")).willReturn(data);

        filter.doFilterInternal(request, response, chain);

        verify(request).setAttribute(eq(EducationContextAttributes.CURRENT_EDUCATION_SYSTEM), dataCaptor.capture());
        assertThat(dataCaptor.getValue()).isEqualTo(data);
        verify(chain).doFilter(request, response);
    }

    @Test
    void shouldReturn400WhenHeaderIsInvalid() throws Exception {
        given(request.getHeader(EducationHttpHeaders.X_EDUCATION_SYSTEM)).willReturn("UNKNOWN");
        given(lookupService.lookupByCode("UNKNOWN"))
                .willThrow(new InvalidEducationSystemException("Education system with code 'UNKNOWN' not found"));

        StringWriter buffer = new StringWriter();
        given(response.getWriter()).willReturn(new PrintWriter(buffer));

        filter.doFilterInternal(request, response, chain);

        verify(response).setStatus(HttpServletResponse.SC_BAD_REQUEST);
        verify(response).setContentType("application/json");
        assertThat(buffer.toString()).contains("\"message\":\"Bad Request: Education system with code 'UNKNOWN' not found\"");
        assertThat(buffer.toString()).contains("\"code\":\"400\"");
        verify(chain, never()).doFilter(request, response);
        verify(request, never()).setAttribute(any(), any());
    }

    @Test
    void shouldNormalizeHeaderToUpperCase() throws Exception {
        given(request.getHeader(EducationHttpHeaders.X_EDUCATION_SYSTEM)).willReturn("russia");
        var data = new EducationContextData(1L, "RUSSIA", "Russia");
        given(lookupService.lookupByCode("russia")).willReturn(data);

        filter.doFilterInternal(request, response, chain);

        verify(request).setAttribute(eq(EducationContextAttributes.CURRENT_EDUCATION_SYSTEM), dataCaptor.capture());
        assertThat(dataCaptor.getValue()).isEqualTo(data);
        verify(chain).doFilter(request, response);
    }
}