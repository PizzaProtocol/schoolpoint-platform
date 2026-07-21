package ru.ildar.schoolpoint.subjects.mapper;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.subjects.dto.SubjectResponse;
import ru.ildar.schoolpoint.subjects.dto.SubjectTypeResponse;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.dictionary.learningarea.entity.LearningAreaEntity;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;

@Component
public class SubjectMapper {

    public SubjectResponse toResponse(SubjectEntity entity) {
        String typeName = null;
        if (entity.getType() != null) {
            typeName = entity.getType().getName();
        }
        LearningAreaEntity la = entity.getLearningArea();
        Long learningAreaId = la != null ? la.getId() : null;
        String learningAreaName = la != null ? la.getName() : null;
        return new SubjectResponse(
            entity.getId(),
            entity.getName(),
            entity.getType() != null ? entity.getType().getId() : null,
            entity.getType() != null ? entity.getType().getCode() : null,
            typeName,
            learningAreaId,
            learningAreaName,
            entity.getSortOrder(),
            entity.isActive()
        );
    }

    public SubjectTypeResponse toTypeResponse(SubjectTypeEntity entity) {
        return new SubjectTypeResponse(
            entity.getId(),
            entity.getCode(),
            entity.getName(),
            entity.getSortOrder(),
            entity.getIsActive()
        );
    }
}
