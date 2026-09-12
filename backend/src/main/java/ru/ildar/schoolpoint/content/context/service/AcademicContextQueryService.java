package ru.ildar.schoolpoint.content.context.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.content.context.dto.GradeContextResponse;
import ru.ildar.schoolpoint.content.context.dto.ProgramContextResponse;
import ru.ildar.schoolpoint.content.context.dto.SubjectContextResponse;
import ru.ildar.schoolpoint.content.context.mapper.ContextMapper;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AcademicContextQueryService {

    private final EducationProgramRepository programRepository;
    private final ProgramGradeRepository programGradeRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final SubjectRepository subjectRepository;
    private final GradeLevelRepository gradeLevelRepository;
    private final ContextMapper contextMapper;

    public List<ProgramContextResponse> findPrograms() {
        return programRepository.findByIsDeletedFalseAndIsArchivedFalse()
                .stream()
                .map(contextMapper::toProgramResponse)
                .toList();
    }

    public List<SubjectContextResponse> findSubjects(Long programId) {
        requireProgram(programId);
        return programGradeSubjectRepository.findDistinctSubjectsByProgramId(programId)
                .stream()
                .map(p -> new SubjectContextResponse(p.getId(), p.getName()))
                .toList();
    }

    public List<GradeContextResponse> findGrades(Long programId, Long subjectId) {
        requireProgram(programId);
        requireSubject(subjectId);
        return programGradeSubjectRepository.findDistinctGradesByProgramIdAndSubjectId(programId, subjectId)
                .stream()
                .map(p -> new GradeContextResponse(p.getId(), p.getName()))
                .toList();
    }

    public List<GradeContextResponse> findGradesByProgram(Long programId) {
        requireProgram(programId);
        return programGradeRepository.findDistinctGradeLevelsByProgramId(programId)
                .stream()
                .map(p -> new GradeContextResponse(p.getId(), p.getName()))
                .toList();
    }

    public List<SubjectContextResponse> findSubjectsByProgramAndGrade(Long programId, Long gradeId) {
        requireProgram(programId);
        requireGradeLevel(gradeId);
        return programGradeSubjectRepository.findDistinctSubjectsByProgramIdAndGradeId(programId, gradeId)
                .stream()
                .map(p -> new SubjectContextResponse(p.getId(), p.getName()))
                .toList();
    }

    private Program requireProgram(Long id) {
        Program program = programRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Program not found with id: " + id));
        if (program.isArchived()) {
            throw new NotFoundException("Program not found with id: " + id);
        }
        return program;
    }

    private SubjectEntity requireSubject(Long id) {
        return subjectRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found with id: " + id));
    }

    private GradeLevelEntity requireGradeLevel(Long id) {
        return gradeLevelRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Grade not found with id: " + id));
    }
}
