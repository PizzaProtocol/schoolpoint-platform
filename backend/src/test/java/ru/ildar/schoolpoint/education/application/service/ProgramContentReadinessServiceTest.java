package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProgramContentReadinessServiceTest {

    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;

    private ProgramContentReadinessService service;

    private static final Long PROGRAM_ID = 100L;

    private ProgramGrade gradeWithSubjects;
    private ProgramGrade gradeWithoutSubjects;

    @BeforeEach
    void setUp() {
        service = new ProgramContentReadinessService(programGradeRepository, programGradeSubjectRepository);

        GradeLevelEntity gradeLevel = mock(GradeLevelEntity.class);
        lenient().when(gradeLevel.getName()).thenReturn("Grade 1");

        gradeWithSubjects = mock(ProgramGrade.class);
        lenient().when(gradeWithSubjects.getId()).thenReturn(1L);
        lenient().when(gradeWithSubjects.getGradeLevel()).thenReturn(gradeLevel);

        gradeWithoutSubjects = mock(ProgramGrade.class);
        lenient().when(gradeWithoutSubjects.getId()).thenReturn(2L);
        lenient().when(gradeWithoutSubjects.getGradeLevel()).thenReturn(gradeLevel);
    }

    @Test
    void programWithoutGrades_throws409() {
        when(programGradeRepository.findByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(List.of());

        assertThatThrownBy(() -> service.ensurePublishable(PROGRAM_ID))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("without grade levels")
                .extracting(e -> ((ConflictException) e).getCode())
                .isEqualTo("PROGRAM_MUST_HAVE_GRADES");
    }

    @Test
    void programWithGradeWithoutSubjects_throws409() {
        when(programGradeRepository.findByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(List.of(gradeWithoutSubjects));
        when(programGradeSubjectRepository.existsByProgramGradeIdAndIsDeletedFalse(gradeWithoutSubjects.getId())).thenReturn(false);

        assertThatThrownBy(() -> service.ensurePublishable(PROGRAM_ID))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("has no subjects")
                .extracting(e -> ((ConflictException) e).getCode())
                .isEqualTo("GRADE_MUST_HAVE_SUBJECTS");

        verify(programGradeSubjectRepository).existsByProgramGradeIdAndIsDeletedFalse(gradeWithoutSubjects.getId());
    }

    @Test
    void programWithGradeWithoutSubjects_failsFirstOffendingGrade() {
        when(programGradeRepository.findByProgramIdAndIsDeletedFalse(PROGRAM_ID))
                .thenReturn(List.of(gradeWithSubjects, gradeWithoutSubjects));
        when(programGradeSubjectRepository.existsByProgramGradeIdAndIsDeletedFalse(gradeWithSubjects.getId())).thenReturn(true);
        when(programGradeSubjectRepository.existsByProgramGradeIdAndIsDeletedFalse(gradeWithoutSubjects.getId())).thenReturn(false);

        assertThatThrownBy(() -> service.ensurePublishable(PROGRAM_ID))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("has no subjects");

        verify(programGradeSubjectRepository).existsByProgramGradeIdAndIsDeletedFalse(gradeWithoutSubjects.getId());
    }

    @Test
    void programWithGradesAndSubjects_isPublishable() {
        when(programGradeRepository.findByProgramIdAndIsDeletedFalse(PROGRAM_ID))
                .thenReturn(List.of(gradeWithSubjects));
        when(programGradeSubjectRepository.existsByProgramGradeIdAndIsDeletedFalse(gradeWithSubjects.getId())).thenReturn(true);

        assertThatCode(() -> service.ensurePublishable(PROGRAM_ID))
                .doesNotThrowAnyException();
    }
}
