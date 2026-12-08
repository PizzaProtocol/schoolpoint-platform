package ru.ildar.schoolpoint.onboarding.application.dto.command;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationMode;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationTargetRole;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;

import static org.junit.jupiter.api.Assertions.*;

class CreateInvitationCommandTest {

    @Test
    void personal_withEmail_passesValidation() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            null,
            null
        );
        
        assertDoesNotThrow(command::validateEmailRequirement);
    }

    @Test
    void personal_withoutEmail_throwsException() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            null,
            null
        );
        
        assertThrows(IllegalArgumentException.class, command::validateEmailRequirement);
    }

    @Test
    void personal_withBlankEmail_throwsException() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "   ",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            null,
            null
        );
        
        assertThrows(IllegalArgumentException.class, command::validateEmailRequirement);
    }

    @Test
    void group_withoutEmail_passesValidation() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            5
        );
        
        assertDoesNotThrow(command::validateEmailRequirement);
    }

    @Test
    void group_withEmail_passesValidation() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "group@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            5
        );
        
        assertDoesNotThrow(command::validateEmailRequirement);
    }

    @Test
    void group_withMaxUsages_passesValidation() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            5
        );
        
        assertDoesNotThrow(command::validateMaxUsages);
    }

    @Test
    void group_withoutMaxUsages_throwsException() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            null
        );
        
        assertThrows(IllegalArgumentException.class, command::validateMaxUsages);
    }

    @Test
    void group_withZeroMaxUsages_throwsException() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            0
        );
        
        assertThrows(IllegalArgumentException.class, command::validateMaxUsages);
    }

    @Test
    void group_withNegativeMaxUsages_throwsException() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            -1
        );
        
        assertThrows(IllegalArgumentException.class, command::validateMaxUsages);
    }

    @Test
    void personal_withoutMaxUsages_passesValidation() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            null,
            null
        );
        
        assertDoesNotThrow(command::validateMaxUsages);
    }

    @Test
    void personal_withMaxUsages_throwsException() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "test@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            null,
            5
        );
        
        assertThrows(IllegalArgumentException.class, command::validateMaxUsages);
    }
    
    @Test
    void emailFormat_invalid_throwsException() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "invalid-email",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            null,
            null
        );
        
        assertThrows(IllegalArgumentException.class, command::validateEmailFormat);
    }
    
    @Test
    void emailFormat_valid_passes() {
        CreateInvitationCommand command = new CreateInvitationCommand(
            "valid@example.com",
            InvitationType.REGISTRATION,
            InvitationMode.PERSONAL,
            InvitationTargetRole.TEACHER,
            1L,
            "Welcome",
            null,
            null
        );
        
        assertDoesNotThrow(command::validateEmailFormat);
    }
    
    @Test
    void emailFormat_nullOrBlank_passes() {
        CreateInvitationCommand command1 = new CreateInvitationCommand(
            null,
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            5
        );
        assertDoesNotThrow(command1::validateEmailFormat);
        
        CreateInvitationCommand command2 = new CreateInvitationCommand(
            "   ",
            InvitationType.REGISTRATION,
            InvitationMode.GROUP,
            InvitationTargetRole.STUDENT,
            1L,
            "Welcome",
            null,
            5
        );
        assertDoesNotThrow(command2::validateEmailFormat);
    }
}
