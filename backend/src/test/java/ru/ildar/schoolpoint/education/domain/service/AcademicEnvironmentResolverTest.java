package ru.ildar.schoolpoint.education.domain.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.education.domain.model.AcademicContext;
import ru.ildar.schoolpoint.education.domain.model.AcademicEnvironment;
import ru.ildar.schoolpoint.education.domain.model.AcademicOrganization;
import ru.ildar.schoolpoint.education.domain.model.EducationSystem;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AcademicEnvironmentResolverTest {

    private AcademicEnvironmentResolver resolver;
    private AcademicContext context;
    private AcademicOrganization organization;

    private static final EducationSystem RUSSIA = new EducationSystem(1L, "RUSSIA", "Россия");
    private static final EducationSystem IB = new EducationSystem(2L, "IB", "International Baccalaureate");

    @BeforeEach
    void setUp() {
        resolver = new AcademicEnvironmentResolver();
        context = mock(AcademicContext.class);
        organization = mock(AcademicOrganization.class);

        when(context.getAcademicOrganization()).thenReturn(organization);
    }

    @Test
    void shouldUseOrganizationDefaultWhenNoOverride() {
        when(context.getLocalEducationSystem()).thenReturn(Optional.empty());
        when(organization.getDefaultEducationSystem()).thenReturn(RUSSIA);

        AcademicEnvironment env = resolver.resolve(context);

        assertEquals(RUSSIA, env.educationSystem());
    }

    @Test
    void shouldUseLocalOverrideBeforeOrganizationDefault() {
        when(context.getLocalEducationSystem()).thenReturn(Optional.of(IB));
        when(organization.getDefaultEducationSystem()).thenReturn(RUSSIA);

        AcademicEnvironment env = resolver.resolve(context);

        assertEquals(IB, env.educationSystem());
    }

    @Test
    void shouldThrowExceptionWhenNoSystemResolved() {
        when(context.getLocalEducationSystem()).thenReturn(Optional.empty());
        when(organization.getDefaultEducationSystem()).thenReturn(null);

        assertThrows(EducationSystemNotResolvedException.class, () -> resolver.resolve(context));
    }

    @Test
    void shouldThrowExceptionWhenContextIsNull() {
        assertThrows(NullPointerException.class, () -> resolver.resolve(null));
    }
}
