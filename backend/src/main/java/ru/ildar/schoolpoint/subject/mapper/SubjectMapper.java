package ru.ildar.schoolpoint.subject.mapper;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.subject.dto.SubjectResponse;
import ru.ildar.schoolpoint.subject.dto.SubjectTypeResponse;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;

@Component("legacySubjectMapper")
public class SubjectMapper {

    public SubjectResponse toResponse(SubjectEntity entity) {
        return new SubjectResponse(
            entity.getId(),
            entity.getName(),
            entity.getType() != null ? entity.getType().getId() : null
        );
    }

    public SubjectTypeResponse toTypeResponse(SubjectTypeEntity entity) {
        return new SubjectTypeResponse(
            entity.getId(),
            entity.getCode(),
            entity.getName(),
            entity.getSortOrder(),
            entity.getActive()
        );
    }
}
