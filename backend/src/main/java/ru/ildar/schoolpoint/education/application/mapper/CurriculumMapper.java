package ru.ildar.schoolpoint.education.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import ru.ildar.schoolpoint.education.application.dto.CurriculumResponse;
import ru.ildar.schoolpoint.education.domain.model.Curriculum;

@Mapper(componentModel = "spring")
public interface CurriculumMapper {

    @Mapping(source = "programGradeSubject.id", target = "programGradeSubjectId")
    @Mapping(source = "programGradeSubject.programGrade.program.id", target = "programId")
    @Mapping(source = "programGradeSubject.programGrade.program.title", target = "programTitle")
    @Mapping(source = "programGradeSubject.subject.id", target = "subjectId")
    @Mapping(source = "programGradeSubject.subject.name", target = "subjectName")
    @Mapping(source = "programGradeSubject.programGrade.gradeLevel.id", target = "gradeLevelId")
    @Mapping(source = "programGradeSubject.programGrade.gradeLevel.name", target = "gradeLevelName")
    @Mapping(source = "programGradeSubject.programGrade.gradeLevel.sortOrder", target = "gradeLevel")
    @Mapping(target = "status", expression = "java(curriculum.getStatus() != null ? curriculum.getStatus().name() : null)")
    CurriculumResponse toResponse(Curriculum curriculum);
}
