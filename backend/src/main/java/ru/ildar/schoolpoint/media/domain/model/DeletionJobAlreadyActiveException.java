package ru.ildar.schoolpoint.media.domain.model;

import ru.ildar.schoolpoint.common.exception.BaseException;

public class DeletionJobAlreadyActiveException extends BaseException {
    public DeletionJobAlreadyActiveException(String message) {
        super(message, "deletion-job-already-active");
    }
}
