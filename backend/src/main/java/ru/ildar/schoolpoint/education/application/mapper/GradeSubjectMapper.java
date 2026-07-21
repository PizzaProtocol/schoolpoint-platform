package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.factory.Mappers;
import ru.ildar.schoolpoint.education.application.dto.GradeSubjectResponse;
import ru.ildar.schoolpoint.education.domain.model.Curriculum;
import ru.ildar.schoolpoint.education.domain.model.GradeSubject;

@Mapper(componentModel = "spring")
public interface GradeSubjectMapper {

    GradeSubjectMapper INSTANCE = Mappers.getMapper(GradeSubjectMapper.class);

    @Mapping(source = "program.id", target = "programId")
    @Mapping(source = "program.title", target = "programTitle")
    @Mapping(source = "subject.id", target = "subjectId")
    @Mapping(source = "subject.name", target = "subjectName")
    @Mapping(source = "grade.id", target = "gradeId")
    @Mapping(source = "grade.name", target = "gradeName")
    @Mapping(source = "curricula", target = "curricula")
    GradeSubjectResponse toResponse(GradeSubject gradeSubject);

    GradeSubjectResponse.CurriculumResponse toCurriculumResponse(Curriculum curriculum);
}
