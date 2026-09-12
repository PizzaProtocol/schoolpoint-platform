package ru.ildar.schoolpoint.content.context.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.content.context.dto.GradeContextResponse;
import ru.ildar.schoolpoint.content.context.dto.ProgramContextResponse;
import ru.ildar.schoolpoint.content.context.dto.SubjectContextResponse;
import ru.ildar.schoolpoint.content.context.mapper.ContextMapper;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.projection.GradeProjection;
import ru.ildar.schoolpoint.education.infrastructure.projection.SubjectProjection;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.domain.model.ProgramStatus;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AcademicContextQueryServiceTest {

    @Mock
    private EducationProgramRepository programRepository;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private SubjectRepository subjectRepository;
    @Mock
    private GradeLevelRepository gradeLevelRepository;
    @Mock
    private ContextMapper contextMapper;

    private AcademicContextQueryService service;

    private static final Long PROGRAM_ID = 100L;
    private static final Long SUBJECT_ID = 200L;
    private static final Long GRADE_ID = 300L;

    private SubjectProjection subjectProjection(Long id, String name) {
        return new SubjectProjection() {
            @Override public Long getId() { return id; }
            @Override public String getName() { return name; }
            @Override public Integer getSortOrder() { return 0; }
        };
    }

    private GradeProjection gradeProjection(Long id, String name) {
        return new GradeProjection() {
            @Override public Long getId() { return id; }
            @Override public String getName() { return name; }
            @Override public Integer getSortOrder() { return 0; }
        };
    }

    @BeforeEach
    void setUp() {
        service = new AcademicContextQueryService(
                programRepository, programGradeRepository, programGradeSubjectRepository,
                subjectRepository, gradeLevelRepository, contextMapper);
    }

    @Nested
    class FindPrograms {

        @Test
        void returnsMappedPrograms() {
            var program = mock(Program.class);
            var response = new ProgramContextResponse(PROGRAM_ID, "Test Program", 1L, false, ProgramStatus.PUBLISHED);
            when(programRepository.findByIsDeletedFalseAndIsArchivedFalse()).thenReturn(List.of(program));
            when(contextMapper.toProgramResponse(program)).thenReturn(response);

            List<ProgramContextResponse> result = service.findPrograms();

            assertThat(result).containsExactly(response);
            verify(programRepository).findByIsDeletedFalseAndIsArchivedFalse();
            verify(contextMapper).toProgramResponse(program);
        }

        @Test
        void returnsEmptyListWhenNoneExist() {
            when(programRepository.findByIsDeletedFalseAndIsArchivedFalse()).thenReturn(List.of());

            List<ProgramContextResponse> result = service.findPrograms();

            assertThat(result).isEmpty();
            verify(programRepository).findByIsDeletedFalseAndIsArchivedFalse();
            verifyNoInteractions(contextMapper);
        }

        @Test
        void delegatesToRepositoryThatExcludesArchived() {
            var published = mock(Program.class);
            var draft = mock(Program.class);
            var response = new ProgramContextResponse(PROGRAM_ID, "Test Program", 1L, false, ProgramStatus.PUBLISHED);
            when(programRepository.findByIsDeletedFalseAndIsArchivedFalse())
                    .thenReturn(List.of(published, draft));
            when(contextMapper.toProgramResponse(any())).thenReturn(response);

            List<ProgramContextResponse> result = service.findPrograms();

            assertThat(result).hasSize(2);
            verify(programRepository).findByIsDeletedFalseAndIsArchivedFalse();
        }
    }

    @Nested
    class FindSubjects {

        @Test
        void returnsSubjectsForExistingProgram() {
            var program = mock(Program.class);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(programGradeSubjectRepository.findDistinctSubjectsByProgramId(PROGRAM_ID))
                    .thenReturn(List.of(subjectProjection(SUBJECT_ID, "Math")));

            List<SubjectContextResponse> result = service.findSubjects(PROGRAM_ID);

            assertThat(result).containsExactly(new SubjectContextResponse(SUBJECT_ID, "Math"));
            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verify(programGradeSubjectRepository).findDistinctSubjectsByProgramId(PROGRAM_ID);
        }

        @Test
        void throwsNotFoundWhenProgramMissing() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.findSubjects(PROGRAM_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining(String.valueOf(PROGRAM_ID));

            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verifyNoInteractions(programGradeSubjectRepository, contextMapper);
        }

        @Test
        void returnsEmptyListWhenProgramHasNoSubjects() {
            var program = mock(Program.class);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(programGradeSubjectRepository.findDistinctSubjectsByProgramId(PROGRAM_ID)).thenReturn(List.of());

            List<SubjectContextResponse> result = service.findSubjects(PROGRAM_ID);

            assertThat(result).isEmpty();
            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verify(programGradeSubjectRepository).findDistinctSubjectsByProgramId(PROGRAM_ID);
            verifyNoInteractions(contextMapper);
        }

        @Test
        void throwsNotFoundWhenProgramArchived() {
            var program = mock(Program.class);
            when(program.isArchived()).thenReturn(true);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));

            assertThatThrownBy(() -> service.findSubjects(PROGRAM_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining(String.valueOf(PROGRAM_ID));

            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verifyNoInteractions(programGradeSubjectRepository, contextMapper);
        }
    }

    @Nested
    class FindGrades {

        @Test
        void returnsGradesForExistingProgramAndSubject() {
            var program = mock(Program.class);
            var subject = mock(SubjectEntity.class);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(subjectRepository.findById(SUBJECT_ID)).thenReturn(Optional.of(subject));
            when(programGradeSubjectRepository.findDistinctGradesByProgramIdAndSubjectId(PROGRAM_ID, SUBJECT_ID))
                    .thenReturn(List.of(gradeProjection(GRADE_ID, "5")));

            List<GradeContextResponse> result = service.findGrades(PROGRAM_ID, SUBJECT_ID);

            assertThat(result).containsExactly(new GradeContextResponse(GRADE_ID, "5"));
            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verify(subjectRepository).findById(SUBJECT_ID);
            verify(programGradeSubjectRepository).findDistinctGradesByProgramIdAndSubjectId(PROGRAM_ID, SUBJECT_ID);
        }

        @Test
        void throwsNotFoundWhenProgramMissing() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.findGrades(PROGRAM_ID, SUBJECT_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining(String.valueOf(PROGRAM_ID));

            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verifyNoInteractions(subjectRepository, programGradeSubjectRepository, contextMapper);
        }

        @Test
        void throwsNotFoundWhenProgramArchived() {
            var program = mock(Program.class);
            when(program.isArchived()).thenReturn(true);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));

            assertThatThrownBy(() -> service.findGrades(PROGRAM_ID, SUBJECT_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining(String.valueOf(PROGRAM_ID));

            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verifyNoInteractions(subjectRepository, programGradeSubjectRepository, contextMapper);
        }

        @Test
        void throwsNotFoundWhenSubjectMissingGlobally() {
            var program = mock(Program.class);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(subjectRepository.findById(SUBJECT_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.findGrades(PROGRAM_ID, SUBJECT_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining(String.valueOf(SUBJECT_ID));

            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verify(subjectRepository).findById(SUBJECT_ID);
            verifyNoInteractions(programGradeSubjectRepository, contextMapper);
        }

        @Test
        void returnsEmptyListWhenSubjectNotInProgram() {
            var program = mock(Program.class);
            var subject = mock(SubjectEntity.class);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(subjectRepository.findById(SUBJECT_ID)).thenReturn(Optional.of(subject));
            when(programGradeSubjectRepository.findDistinctGradesByProgramIdAndSubjectId(PROGRAM_ID, SUBJECT_ID))
                    .thenReturn(List.of());

            List<GradeContextResponse> result = service.findGrades(PROGRAM_ID, SUBJECT_ID);

            assertThat(result).isEmpty();
            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verify(subjectRepository).findById(SUBJECT_ID);
            verify(programGradeSubjectRepository).findDistinctGradesByProgramIdAndSubjectId(PROGRAM_ID, SUBJECT_ID);
            verifyNoInteractions(contextMapper);
        }
    }

    @Nested
    class FindGradesByProgram {

        @Test
        @DisplayName("Test A: returns grades with and without subjects")
        void returnsGradesWithAndWithoutSubjects() {
            var program = mock(Program.class);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(programGradeRepository.findDistinctGradeLevelsByProgramId(PROGRAM_ID))
                    .thenReturn(List.of(
                            gradeProjection(1L, "1"),
                            gradeProjection(2L, "2")
                    ));

            List<GradeContextResponse> result = service.findGradesByProgram(PROGRAM_ID);

            assertThat(result).hasSize(2);
            assertThat(result).extracting(GradeContextResponse::id).containsExactly(1L, 2L);
            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verify(programGradeRepository).findDistinctGradeLevelsByProgramId(PROGRAM_ID);
        }

        @Test
        @DisplayName("Test B: returns grade with zero subjects")
        void returnsGradeWithZeroSubjects() {
            var program = mock(Program.class);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(programGradeRepository.findDistinctGradeLevelsByProgramId(PROGRAM_ID))
                    .thenReturn(List.of(gradeProjection(7L, "7")));

            List<GradeContextResponse> result = service.findGradesByProgram(PROGRAM_ID);

            assertThat(result).hasSize(1);
            assertThat(result.get(0).id()).isEqualTo(7L);
            verify(programGradeRepository).findDistinctGradeLevelsByProgramId(PROGRAM_ID);
        }

        @Test
        @DisplayName("Test C: deduplicates multiple ProgramGrade records for same GradeLevel")
        void deduplicatesMultipleProgramGradesForSameGradeLevel() {
            var program = mock(Program.class);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(programGradeRepository.findDistinctGradeLevelsByProgramId(PROGRAM_ID))
                    .thenReturn(List.of(gradeProjection(7L, "7")));

            List<GradeContextResponse> result = service.findGradesByProgram(PROGRAM_ID);

            assertThat(result).hasSize(1);
            assertThat(result.get(0).id()).isEqualTo(7L);
            verify(programGradeRepository).findDistinctGradeLevelsByProgramId(PROGRAM_ID);
        }

        @Test
        @DisplayName("Test D: returns only grades belonging to the requested program")
        void returnsOnlyGradesForRequestedProgram() {
            var program = mock(Program.class);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(programGradeRepository.findDistinctGradeLevelsByProgramId(PROGRAM_ID))
                    .thenReturn(List.of(
                            gradeProjection(1L, "1"),
                            gradeProjection(2L, "2")
                    ));

            List<GradeContextResponse> result = service.findGradesByProgram(PROGRAM_ID);

            assertThat(result).hasSize(2);
            assertThat(result).extracting(GradeContextResponse::id).containsExactly(1L, 2L);
            verify(programGradeRepository).findDistinctGradeLevelsByProgramId(PROGRAM_ID);
        }

        @Test
        @DisplayName("Test F: returns all grades regardless of subjectId")
        void returnsAllGradesRegardlessOfSubject() {
            var program = mock(Program.class);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(programGradeRepository.findDistinctGradeLevelsByProgramId(PROGRAM_ID))
                    .thenReturn(List.of(
                            gradeProjection(1L, "1"),
                            gradeProjection(2L, "2"),
                            gradeProjection(7L, "7")
                    ));

            List<GradeContextResponse> result = service.findGradesByProgram(PROGRAM_ID);

            assertThat(result).hasSize(3);
            assertThat(result).extracting(GradeContextResponse::id).containsExactly(1L, 2L, 7L);
            verify(programGradeRepository).findDistinctGradeLevelsByProgramId(PROGRAM_ID);
        }

        @Test
        @DisplayName("throwsNotFoundWhenProgramMissing")
        void throwsNotFoundWhenProgramMissing() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.findGradesByProgram(PROGRAM_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining(String.valueOf(PROGRAM_ID));

            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verifyNoInteractions(programGradeRepository);
        }

        @Test
        @DisplayName("throwsNotFoundWhenProgramArchived")
        void throwsNotFoundWhenProgramArchived() {
            var program = mock(Program.class);
            when(program.isArchived()).thenReturn(true);
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));

            assertThatThrownBy(() -> service.findGradesByProgram(PROGRAM_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining(String.valueOf(PROGRAM_ID));

            verify(programRepository).findByIdAndIsDeletedFalse(PROGRAM_ID);
            verifyNoInteractions(programGradeRepository);
        }
    }
}
