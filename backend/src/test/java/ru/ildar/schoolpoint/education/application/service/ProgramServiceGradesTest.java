package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.mapper.GradeLevelMapper;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeResponse;
import ru.ildar.schoolpoint.education.application.dto.UpdateGradesRequest;
import ru.ildar.schoolpoint.education.application.mapper.ProgramMapper;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProgramServiceGradesTest {

    @Mock
    private EducationProgramRepository programRepository;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private EducationSystemRepository educationSystemRepository;
    @Mock
    private GradeLevelRepository gradeLevelRepository;
    @Mock
    private GradeLevelMapper gradeLevelMapper;
    @Mock
    private SubjectRepository subjectRepository;
    @Mock
    private ProgramMapper programMapper;
    @Mock
    private ProgramStructureService programStructureService;
    @Mock
    private Audit audit;

    private ProgramService service;

    private static final Long USER_ID = 1L;
    private static final Long PROGRAM_ID = 100L;
    private static final Long GRADE_ID = 200L;
    private static final Long GRADE_LEVEL_ID = 300L;
    private static final Long SUBJECT_ID = 400L;

    private Program activeProgram;
    private ProgramGrade grade;
    private GradeLevelEntity gradeLevel;
    private GradeLevelEntity otherGradeLevel;
    private ProgramGradeSubject subject;

    @BeforeEach
    void setUp() {
        service = new ProgramService(
                programRepository, programGradeRepository, programGradeSubjectRepository,
                topicRepository, lessonRepository,
                educationSystemRepository, gradeLevelRepository, gradeLevelMapper,
                subjectRepository, new ProgramTargetUserResolver(userRepository), programMapper, programStructureService,
                mock(ProgramDraftFactory.class), audit, mock(ProgramValidationService.class),
                mock(TopicQueryService.class), mock(ProgramGradeSubjectAggregateService.class),
                mock(AggregateCalculationService.class)
        );

        AuditDsl auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);

        activeProgram = mock(Program.class);
        lenient().when(activeProgram.getId()).thenReturn(PROGRAM_ID);

        gradeLevel = mock(GradeLevelEntity.class);
        lenient().when(gradeLevel.getId()).thenReturn(GRADE_LEVEL_ID);

        otherGradeLevel = mock(GradeLevelEntity.class);
        lenient().when(otherGradeLevel.getId()).thenReturn(GRADE_LEVEL_ID + 1);

        grade = mock(ProgramGrade.class);
        lenient().when(grade.getId()).thenReturn(GRADE_ID);
        lenient().when(grade.getGradeLevel()).thenReturn(gradeLevel);
        lenient().when(grade.getProgram()).thenReturn(activeProgram);

        subject = mock(ProgramGradeSubject.class);
        lenient().when(subject.getId()).thenReturn(SUBJECT_ID);
    }

    private void stubActiveProgram() {
        lenient().when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID))
                .thenReturn(Optional.of(activeProgram));
    }

    private void stubExistingGrades(List<ProgramGrade> grades) {
        lenient().when(programGradeRepository.findByProgramIdAndIsDeletedFalse(PROGRAM_ID))
                .thenReturn(grades);
        lenient().when(gradeLevelRepository.findById(GRADE_LEVEL_ID)).thenReturn(Optional.of(gradeLevel));
        lenient().when(gradeLevelRepository.findById(GRADE_LEVEL_ID + 1)).thenReturn(Optional.of(otherGradeLevel));
        lenient().when(gradeLevelMapper.toResponse(any())).thenReturn(null);
    }

    // ========= updateGrades() =========

    @Nested
    class UpdateGradesDiff {

        @Test
        void keepsExistingGradesWhenRequestUnchanged() {
            stubActiveProgram();
            stubExistingGrades(List.of(grade));

            List<ProgramGradeResponse> result =
                    service.updateGrades(PROGRAM_ID, new UpdateGradesRequest(List.of(GRADE_LEVEL_ID)), USER_ID);

            assertThat(result).hasSize(1);
            verify(grade, never()).markDeleted(any());
            verify(gradeLevelRepository).findById(GRADE_LEVEL_ID);
            verify(programGradeRepository, never()).save(any(ProgramGrade.class));
        }

        @Test
        void keepsGradeIdsAfterSecondCallWithSameList() {
            stubActiveProgram();
            stubExistingGrades(List.of(grade));

            service.updateGrades(PROGRAM_ID, new UpdateGradesRequest(List.of(GRADE_LEVEL_ID)), USER_ID);
            verify(grade, never()).markDeleted(any());

            service.updateGrades(PROGRAM_ID, new UpdateGradesRequest(List.of(GRADE_LEVEL_ID)), USER_ID);
            verify(grade, never()).markDeleted(any());
            assertThat(grade.getId()).isEqualTo(GRADE_ID);
        }

        @Test
        void addsOnlyNewGradeLevels() {
            stubActiveProgram();
            stubExistingGrades(List.of(grade));
            when(gradeLevelRepository.findById(GRADE_LEVEL_ID)).thenReturn(Optional.of(gradeLevel));
            when(gradeLevelRepository.findById(GRADE_LEVEL_ID + 1)).thenReturn(Optional.of(otherGradeLevel));

            service.updateGrades(PROGRAM_ID,
                    new UpdateGradesRequest(List.of(GRADE_LEVEL_ID, GRADE_LEVEL_ID + 1)), USER_ID);

            @SuppressWarnings("unchecked")
            ArgumentCaptor<List<ProgramGrade>> captor = ArgumentCaptor.forClass(List.class);
            verify(programGradeRepository, atLeastOnce()).saveAll(captor.capture());
            List<ProgramGrade> added = captor.getAllValues().stream()
                    .flatMap(List::stream)
                    .filter(pg -> pg.getGradeLevel().getId().equals(GRADE_LEVEL_ID + 1))
                    .toList();
            assertThat(added).hasSize(1);
            assertThat(added.get(0).getProgram()).isEqualTo(activeProgram);
            assertThat(added.get(0).getGradeLevel()).isEqualTo(otherGradeLevel);
            verify(grade, never()).markDeleted(any());
        }

        @Test
        void removesGradesNoLongerRequested() {
            ProgramGrade otherGrade = mock(ProgramGrade.class);
            when(otherGrade.getId()).thenReturn(GRADE_ID + 1);
            when(otherGrade.getGradeLevel()).thenReturn(otherGradeLevel);
            when(otherGrade.getProgram()).thenReturn(activeProgram);
            stubActiveProgram();
            stubExistingGrades(List.of(grade, otherGrade));

            service.updateGrades(PROGRAM_ID, new UpdateGradesRequest(List.of(GRADE_LEVEL_ID)), USER_ID);

            verify(grade, never()).markDeleted(any());
            verify(otherGrade).markDeleted(USER_ID);
            verify(programGradeRepository).saveAll(List.of(otherGrade));
        }

        @Test
        void removingGradeWithActiveSubjects_throws409() {
            stubActiveProgram();
            stubExistingGrades(List.of(grade));
            when(programGradeSubjectRepository.existsByProgramGradeIdAndIsDeletedFalse(GRADE_ID))
                    .thenReturn(true);

            assertThatThrownBy(() -> service.updateGrades(PROGRAM_ID,
                    new UpdateGradesRequest(List.of(GRADE_LEVEL_ID + 1)), USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("active subject");

            verify(grade, never()).markDeleted(any());
            verify(programGradeRepository, never()).saveAll(any());
        }

        @Test
        void deduplicatesGradeLevelIdsInRequest() {
            stubActiveProgram();
            stubExistingGrades(List.of(grade));
            when(gradeLevelRepository.findById(GRADE_LEVEL_ID)).thenReturn(Optional.of(gradeLevel));

            service.updateGrades(PROGRAM_ID,
                    new UpdateGradesRequest(List.of(GRADE_LEVEL_ID, GRADE_LEVEL_ID, GRADE_LEVEL_ID)), USER_ID);

            verify(gradeLevelRepository, times(1)).findById(GRADE_LEVEL_ID);
            verify(grade, never()).markDeleted(any());
        }

        @Test
        void unknownGradeLevel_throws404() {
            stubActiveProgram();
            stubExistingGrades(List.of(grade));
            when(gradeLevelRepository.findById(GRADE_LEVEL_ID + 1)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.updateGrades(PROGRAM_ID,
                    new UpdateGradesRequest(List.of(GRADE_LEVEL_ID + 1)), USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("GradeLevel not found");

            verify(grade, never()).markDeleted(any());
        }

        @Test
        void nonExistentProgram_throws404() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.updateGrades(PROGRAM_ID,
                    new UpdateGradesRequest(List.of(GRADE_LEVEL_ID)), USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Program not found");
        }
    }

    // ========= deleteSubject() =========

    @Nested
    class DeleteSubject {

        @Test
        void deletesSubjectWithoutTopics() {
            stubActiveProgram();
            when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(SUBJECT_ID))
                    .thenReturn(Optional.of(subject));
            when(topicRepository.existsByProgramGradeSubjectIdAndIsDeletedFalse(SUBJECT_ID))
                    .thenReturn(false);

            service.deleteSubject(PROGRAM_ID, SUBJECT_ID, USER_ID);

            verify(subject).markDeleted(USER_ID);
            verify(programGradeSubjectRepository).save(subject);
        }

        @Test
        void subjectWithTopics_throws409() {
            stubActiveProgram();
            when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(SUBJECT_ID))
                    .thenReturn(Optional.of(subject));
            when(topicRepository.existsByProgramGradeSubjectIdAndIsDeletedFalse(SUBJECT_ID))
                    .thenReturn(true);

            assertThatThrownBy(() -> service.deleteSubject(PROGRAM_ID, SUBJECT_ID, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("with content");

            verify(subject, never()).markDeleted(any());
            verify(programGradeSubjectRepository, never()).save(any());
        }

        @Test
        void nonExistentSubject_throws404() {
            stubActiveProgram();
            when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(SUBJECT_ID))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.deleteSubject(PROGRAM_ID, SUBJECT_ID, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("ProgramGradeSubject not found");
        }

        @Test
        void nonExistentProgram_throws404() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.deleteSubject(PROGRAM_ID, SUBJECT_ID, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Program not found");

            verify(programGradeSubjectRepository, never()).findByIdAndIsDeletedFalse(any());
        }
    }
}
