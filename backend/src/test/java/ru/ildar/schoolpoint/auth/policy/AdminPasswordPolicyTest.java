package ru.ildar.schoolpoint.auth.policy;

import org.junit.jupiter.api.Test;
import org.springframework.core.env.Environment;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AdminPasswordPolicyTest {

    private AdminPasswordPolicy policyWith(String strictValue, String... profiles) {
        Environment environment = mock(Environment.class);
        when(environment.getProperty("app.admin.strict-password-policy", Boolean.class, true))
                .thenReturn(Boolean.parseBoolean(strictValue));
        when(environment.getActiveProfiles()).thenReturn(profiles);
        return new AdminPasswordPolicy(environment);
    }

    @Test
    void strictPolicy_acceptsStrongPassword() {
        AdminPasswordPolicy policy = policyWith("true");
        assertThatCode(() -> policy.validate("StrongPass123!")).doesNotThrowAnyException();
    }

    @Test
    void strictPolicy_rejectsShortPassword() {
        AdminPasswordPolicy policy = policyWith("true");
        assertThatThrownBy(() -> policy.validate("Short1!"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("12 characters");
    }

    @Test
    void strictPolicy_rejectsMissingComplexity() {
        AdminPasswordPolicy policy = policyWith("true");
        assertThatThrownBy(() -> policy.validate("aaaaaaaaaaaaaaaa"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("uppercase");
    }

    @Test
    void nonStrictPolicy_skipsValidation() {
        AdminPasswordPolicy policy = policyWith("false");
        assertThatCode(() -> policy.validate("weak")).doesNotThrowAnyException();
    }

    @Test
    void productionProfileWithDisabledStrictPolicy_throws() {
        AdminPasswordPolicy policy = policyWith("false", "prod");
        assertThatThrownBy(() -> policy.validate("weak"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("SECURITY VIOLATION");
    }
}
