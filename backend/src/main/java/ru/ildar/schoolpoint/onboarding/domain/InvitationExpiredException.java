package ru.ildar.schoolpoint.onboarding.domain;

import ru.ildar.schoolpoint.common.exception.BusinessException;

public class InvitationExpiredException extends BusinessException {

    public InvitationExpiredException() {
        super("Invitation has expired");
    }
}