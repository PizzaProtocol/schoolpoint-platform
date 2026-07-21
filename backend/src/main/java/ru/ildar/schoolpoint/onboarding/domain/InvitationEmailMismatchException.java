package ru.ildar.schoolpoint.onboarding.domain;

import ru.ildar.schoolpoint.common.exception.BusinessException;

public class InvitationEmailMismatchException extends BusinessException {

    public InvitationEmailMismatchException() {
        super("Invitation belongs to another account");
    }
}