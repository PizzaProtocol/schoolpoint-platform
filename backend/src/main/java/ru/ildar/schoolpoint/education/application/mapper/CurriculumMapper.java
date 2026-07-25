package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import ru.ildar.schoolpoint.education.application.dto.CurriculumResponse;
import ru.ildar.schoolpoint.education.domain.model.Curriculum;

@Mapper(componentModel = "spring")
public interface CurriculumMapper {

    @Mapping(source = "gradeSubject.id", target = "gradeSubjectId")
    @Mapping(source = "gradeSubject.program.id", target = "programId")
    @Mapping(source = "gradeSubject.program.title", target = "programTitle")
    @Mapping(source = "gradeSubject.subject.id", target = "subjectId")
    @Mapping(source = "gradeSubject.subject.name", target = "subjectName")
    @Mapping(source = "gradeSubject.grade.id", target = "gradeId")
    @Mapping(source = "gradeSubject.grade.name", target = "gradeName")
    @Mapping(target = "status", expression = "java(curriculum.getStatus() != null ? curriculum.getStatus().name() : null)")
    CurriculumResponse toResponse(Curriculum curriculum);
}
