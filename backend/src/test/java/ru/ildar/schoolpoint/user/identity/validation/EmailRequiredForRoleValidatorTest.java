package ru.ildar.schoolpoint.user.identity.validation;

import jakarta.validation.ConstraintValidatorContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class EmailRequiredForRoleValidatorTest {

    private EmailRequiredForRoleValidator validator;
    private ConstraintValidatorContext ctx;
    private ConstraintValidatorContext.ConstraintViolationBuilder builder;

    @BeforeEach
    void setUp() {
        validator = new EmailRequiredForRoleValidator();
        EmailRequiredForRole annotation = mock(EmailRequiredForRole.class);
        when(annotation.emailField()).thenReturn("email");
        when(annotation.roleField()).thenReturn("role");
        validator.initialize(annotation);

        ctx = mock(ConstraintValidatorContext.class);
        builder = mock(ConstraintValidatorContext.ConstraintViolationBuilder.class);
        when(ctx.buildConstraintViolationWithTemplate(anyString())).thenReturn(builder);
        var nodeBuilder = mock(ConstraintValidatorContext.ConstraintViolationBuilder.NodeBuilderCustomizableContext.class);
        when(builder.addPropertyNode(anyString())).thenReturn(nodeBuilder);
    }

    // ========== Valid: STUDENT (email optional) ==========

    @Test
    void student_withoutEmail_valid() {
        assertTrue(validator.isValid(new TestDto(null, "STUDENT"), ctx));
    }

    @Test
    void student_withEmail_valid() {
        assertTrue(validator.isValid(new TestDto("student@school.com", "STUDENT"), ctx));
    }

    // ========== Valid: roles with email ==========

    @Test
    void teacher_withEmail_valid() {
        assertTrue(validator.isValid(new TestDto("teacher@school.com", "TEACHER"), ctx));
    }

    @Test
    void parent_withEmail_valid() {
        assertTrue(validator.isValid(new TestDto("parent@school.com", "PARENT"), ctx));
    }

    @Test
    void administrator_withEmail_valid() {
        assertTrue(validator.isValid(new TestDto("admin@school.com", "ADMINISTRATOR"), ctx));
    }

    @Test
    void systemAdmin_withEmail_valid() {
        assertTrue(validator.isValid(new TestDto("sysadmin@school.com", "SYSTEM_ADMIN"), ctx));
    }

    // ========== Role with whitespace ==========

    @Test
    void roleWithWhitespace_student_valid() {
        assertTrue(validator.isValid(new TestDto(null, "  student  "), ctx));
    }

    @Test
    void roleWithWhitespace_teacher_invalid() {
        assertFalse(validator.isValid(new TestDto(null, "  TEACHER  "), ctx));
    }

    // ========== Role in lowercase ==========

    @Test
    void roleLowercase_teacher_invalid() {
        assertFalse(validator.isValid(new TestDto(null, "teacher"), ctx));
    }

    @Test
    void roleLowercaseWithWhitespace_invalid() {
        assertFalse(validator.isValid(new TestDto(null, "  teacher  "), ctx));
    }

    // ========== Invalid: roles without email ==========

    @Test
    void teacher_withoutEmail_invalid() {
        assertFalse(validator.isValid(new TestDto(null, "TEACHER"), ctx));
        verify(ctx).disableDefaultConstraintViolation();
        verify(ctx).buildConstraintViolationWithTemplate("Email is required for TEACHER");
        verify(builder).addPropertyNode("email");
    }

    @Test
    void parent_withoutEmail_invalid() {
        assertFalse(validator.isValid(new TestDto("", "PARENT"), ctx));
    }

    @Test
    void administrator_withoutEmail_invalid() {
        assertFalse(validator.isValid(new TestDto(null, "ADMINISTRATOR"), ctx));
    }

    @Test
    void systemAdmin_withoutEmail_invalid() {
        assertFalse(validator.isValid(new TestDto("   ", "SYSTEM_ADMIN"), ctx));
    }

    // ========== Null/blank role delegated to @NotNull ==========

    @Test
    void nullRole_passesValidation() {
        assertTrue(validator.isValid(new TestDto("any@school.com", null), ctx));
    }

    @Test
    void blankRole_passesValidation() {
        assertTrue(validator.isValid(new TestDto("any@school.com", ""), ctx));
    }

    // ========== Unknown role ==========

    @Test
    void unknownRole_invalid() {
        assertFalse(validator.isValid(new TestDto("any@school.com", "SUPER_ADMIN"), ctx));
        verify(ctx).buildConstraintViolationWithTemplate("Unknown role: SUPER_ADMIN");
        verify(builder).addPropertyNode("role");
    }

    @Test
    void unknownRoleWithWhitespace_invalid() {
        assertFalse(validator.isValid(new TestDto("any@school.com", " super_admin "), ctx));
        verify(ctx).buildConstraintViolationWithTemplate("Unknown role: super_admin");
    }

    // ========== Null bean ==========

    @Test
    void nullBean_valid() {
        assertTrue(validator.isValid(null, ctx));
    }

    // ========== Reflection: missing property ==========

    @Test
    void missingRoleProperty_throwsException() {
        validator.initialize(mockAnnotation("email", "nonexistentRole"));

        IllegalStateException ex = assertThrows(IllegalStateException.class,
            () -> validator.isValid(new TestDto("e@m.com", "STUDENT"), ctx));
        assertTrue(ex.getMessage().contains("nonexistentRole"));
    }

    // ========== Wrong email field type ==========

    @Test
    void emailFieldIsNotString_throwsException() {
        validator.initialize(mockAnnotation("email", "role"));

        // DTO with Integer email field — wrong type
        record BadDto(Integer email, String role) {}
        var bad = new BadDto(42, "STUDENT");

        assertThrows(IllegalStateException.class,
            () -> validator.isValid(bad, ctx));
    }

    // ========== Wrong role field type ==========

    @Test
    void roleFieldIsNotStringNorEnum_throwsException() {
        validator.initialize(mockAnnotation("email", "role"));

        // DTO with Long role field — wrong type
        record BadDto(String email, Long role) {}
        var bad = new BadDto("e@m.com", 123L);

        assertThrows(IllegalStateException.class,
            () -> validator.isValid(bad, ctx));
    }

    // ========== Reflection: missing email property ==========

    @Test
    void missingEmailProperty_throwsException() {
        validator.initialize(mockAnnotation("nonexistentEmail", "role"));

        IllegalStateException ex = assertThrows(IllegalStateException.class,
            () -> validator.isValid(new TestDto("e@m.com", "STUDENT"), ctx));
        assertTrue(ex.getMessage().contains("nonexistentEmail"));
    }

    // ========== Bean-style accessor support ==========

    @Test
    void beanStyleAccessor_works() {
        validator.initialize(mockAnnotation("email", "role"));

        assertTrue(validator.isValid(new BeanStyleDto("student@m.com", "STUDENT"), ctx));
        assertFalse(validator.isValid(new BeanStyleDto(null, "TEACHER"), ctx));
    }

    // ========== Helpers ==========

    private record TestDto(String email, String role) {}

    @SuppressWarnings("unused")
    private static class BeanStyleDto {
        private String email;
        private String role;

        BeanStyleDto(String email, String role) {
            this.email = email;
            this.role = role;
        }

        public String getEmail() { return email; }
        public String getRole() { return role; }
    }

    private static EmailRequiredForRole mockAnnotation(String emailField, String roleField) {
        EmailRequiredForRole ann = mock(EmailRequiredForRole.class);
        when(ann.emailField()).thenReturn(emailField);
        when(ann.roleField()).thenReturn(roleField);
        return ann;
    }
}