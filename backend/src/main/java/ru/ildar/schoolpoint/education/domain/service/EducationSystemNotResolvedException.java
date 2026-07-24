package ru.ildar.schoolpoint.education.domain.service;

import ru.ildar.schoolpoint.common.exception.BaseException;
import ru.ildar.schoolpoint.education.domain.model.AcademicContext;

public class EducationSystemNotResolvedException extends BaseException {

    public static final String ERROR_CODE = "EDUCATION_SYSTEM_NOT_RESOLVED";

    public EducationSystemNotResolvedException(AcademicContext context) {
        super("Education system could not be resolved for context: " + context.getClass().getSimpleName(),
              ERROR_CODE);
    }
}
