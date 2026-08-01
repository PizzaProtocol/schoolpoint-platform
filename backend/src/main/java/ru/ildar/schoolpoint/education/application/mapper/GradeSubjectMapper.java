package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import ru.ildar.schoolpoint.education.application.dto.GradeSubjectResponse;
import ru.ildar.schoolpoint.education.domain.model.GradeSubject;

/**
 * @deprecated Legacy mapper for {@link GradeSubject}.
 * GradeSubject is read-only legacy data; new code must use ProgramGradeSubject.
 */
@Deprecated(forRemoval = true)
@Mapper(componentModel = "spring")
public interface GradeSubjectMapper {

    @Mapping(source = "program.id", target = "programId")
    @Mapping(source = "program.title", target = "programTitle")
    @Mapping(source = "subject.id", target = "subjectId")
    @Mapping(source = "subject.name", target = "subjectName")
    @Mapping(source = "grade.id", target = "gradeId")
    @Mapping(source = "grade.name", target = "gradeName")
    GradeSubjectResponse toResponse(GradeSubject gradeSubject);
}
