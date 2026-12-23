package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;

@Mapper(componentModel = "spring")
public interface ProgramGradeSubjectMapper {

    /**
     * Агрегаты уроков рассчитываются batch-сервисом
     * {@code ProgramGradeSubjectAggregateService} поверх DTO и намеренно
     * не маппятся из сущности (у {@link ProgramGradeSubject} их нет).
     */
    @Mapping(source = "programGrade.id", target = "programGradeId")
    @Mapping(source = "programGrade.program.id", target = "programId")
    @Mapping(source = "programGrade.gradeLevel.id", target = "gradeLevelId")
    @Mapping(source = "programGrade.gradeLevel.name", target = "gradeLevelName")
    @Mapping(source = "programGrade.gradeLevel.sortOrder", target = "gradeLevel")
    @Mapping(source = "subject.id", target = "subjectId")
    @Mapping(source = "subject.name", target = "subjectName")
    @Mapping(source = "isActive", target = "active")
    @Mapping(target = "lessonsActualTotal", ignore = true)
    @Mapping(target = "lessonsPlannedTotal", ignore = true)
    ProgramGradeSubjectResponse toResponse(ProgramGradeSubject pgs);
}
