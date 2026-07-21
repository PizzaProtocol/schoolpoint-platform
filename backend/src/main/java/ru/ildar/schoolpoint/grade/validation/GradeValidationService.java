package ru.ildar.schoolpoint.grade.validation;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;

@Component
public class GradeValidationService {

    public void validateActiveGradeValue(GradeValueEntity gradeValue) {
        if (!gradeValue.isActive()) {
            throw new BusinessException("Grade value is inactive");
        }
        if (!gradeValue.getScale().isActive()) {
            throw new BusinessException("Grade scale is inactive");
        }
    }

    public void validateEnrollment(boolean enrolled) {
        if (!enrolled) {
            throw new BusinessException("Student is not enrolled in this course");
        }
    }

}
