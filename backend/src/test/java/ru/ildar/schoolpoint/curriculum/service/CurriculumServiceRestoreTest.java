package ru.ildar.schoolpoint.curriculum.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.CurriculumRestoreRequest;
import ru.ildar.schoolpoint.education.application.dto.CurriculumResponse;
import ru.ildar.schoolpoint.education.application.mapper.CurriculumMapper;
import ru.ildar.schoolpoint.education.application.service.CurriculumService;
import ru.ildar.schoolpoint.education.domain.model.Curriculum;
import ru.ildar.schoolpoint.education.domain.model.CurriculumStatus;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationCurriculumRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CurriculumServiceRestoreTest {

    @Mock
    private EducationCurriculumRepository curriculumRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private EducationProgramRepository programRepository;
    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private CurriculumMapper curriculumMapper;
    @Mock
    private Audit audit;

    private CurriculumService service;

    @Captor
    private ArgumentCaptor<Curriculum> curriculumCaptor;

    private static final Long USER_ID = 1L;
    private static final Long CURRICULUM_ID = 100L;
    private static final Long GRADE_SUBJECT_ID = 200L;
    private static final Long PROGRAM_ID = 300L;

    private Program program;
    private ProgramGrade programGrade;
    private ProgramGradeSubject pgs;
    private Curriculum deletedCurriculum;
    private Curriculum activeCurriculum;
    private CurriculumRestoreRequest emptyRequest;

    private AuditDsl auditDsl;

    @BeforeEach
    void setUp() {
        service = new CurriculumService(
                curriculumRepository, programGradeSubjectRepository, programRepository,
                topicRepository, curriculumMapper, audit
        );

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any())).thenReturn(auditDsl);

        program = mock(Program.class);
        lenient().when(program.getId()).thenReturn(PROGRAM_ID);

        programGrade = mock(ProgramGrade.class);
        lenient().when(programGrade.getProgram()).thenReturn(program);

        pgs = mock(ProgramGradeSubject.class);
        lenient().when(pgs.getId()).thenReturn(GRADE_SUBJECT_ID);
        lenient().when(pgs.getProgramGrade()).thenReturn(programGrade);

        deletedCurriculum = mock(Curriculum.class);
        lenient().when(deletedCurriculum.getId()).thenReturn(CURRICULUM_ID);
        lenient().when(deletedCurriculum.getProgramGradeSubject()).thenReturn(pgs);
        lenient().when(deletedCurriculum.getTitle()).thenReturn("Test Curriculum");
        lenient().when(deletedCurriculum.isDeleted()).thenReturn(true);

        activeCurriculum = mock(Curriculum.class);
        lenient().when(activeCurriculum.getId()).thenReturn(CURRICULUM_ID);
        lenient().when(activeCurriculum.getProgramGradeSubject()).thenReturn(pgs);
        lenient().when(activeCurriculum.getTitle()).thenReturn("Test Curriculum");
        lenient().when(activeCurriculum.isDeleted()).thenReturn(false);

        emptyRequest = new CurriculumRestoreRequest();
    }

    @Nested
    class HappyPath {

        @Test
        void restoreSoftDeletedCurriculum() {
            when(curriculumRepository.findById(CURRICULUM_ID)).thenReturn(Optional.of(deletedCurriculum));
            when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(GRADE_SUBJECT_ID)).thenReturn(Optional.of(pgs));
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(curriculumRepository.saveAndFlush(any())).thenReturn(deletedCurriculum);

            CurriculumResponse expectedResponse = new CurriculumResponse();
            expectedResponse.setId(CURRICULUM_ID);
            when(curriculumMapper.toResponse(deletedCurriculum)).thenReturn(expectedResponse);

            CurriculumResponse result = service.restore(CURRICULUM_ID, emptyRequest, USER_ID);

            assertThat(result.getId()).isEqualTo(CURRICULUM_ID);
            verify(deletedCurriculum).restore(USER_ID);
            verify(curriculumRepository).saveAndFlush(deletedCurriculum);
            verify(auditDsl).commit();
        }

        @Test
        void preservesOriginalStatus() {
            when(curriculumRepository.findById(CURRICULUM_ID)).thenReturn(Optional.of(deletedCurriculum));
            when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(GRADE_SUBJECT_ID)).thenReturn(Optional.of(pgs));
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(curriculumRepository.saveAndFlush(any())).thenReturn(deletedCurriculum);

            CurriculumResponse expectedResponse = new CurriculumResponse();
            expectedResponse.setId(CURRICULUM_ID);
            expectedResponse.setStatus("PUBLISHED");
            when(curriculumMapper.toResponse(deletedCurriculum)).thenReturn(expectedResponse);

            CurriculumResponse result = service.restore(CURRICULUM_ID, emptyRequest, USER_ID);

            assertThat(result.getStatus()).isEqualTo("PUBLISHED");
            verify(deletedCurriculum).restore(USER_ID);
        }

        @Test
        void recordsAuditEvent() {
            when(curriculumRepository.findById(CURRICULUM_ID)).thenReturn(Optional.of(deletedCurriculum));
            when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(GRADE_SUBJECT_ID)).thenReturn(Optional.of(pgs));
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(curriculumRepository.saveAndFlush(any())).thenReturn(deletedCurriculum);
            when(curriculumMapper.toResponse(any())).thenReturn(new CurriculumResponse());

            service.restore(CURRICULUM_ID, emptyRequest, USER_ID);

            verify(auditDsl).custom(
                    eq(AuditEventType.CURRICULUM_RESTORED),
                    eq("CURRICULUM"),
                    eq(String.valueOf(CURRICULUM_ID)),
                    eq("Test Curriculum"),
                    any()
            );
            verify(auditDsl).by(eq(USER_ID), isNull(), isNull(), isNull());
            verify(auditDsl).commit();
        }
    }

    @Nested
    class Idempotency {

        @Test
        void restoreAlreadyActiveCurriculum_returnsCurrentStateWithoutChanges() {
            when(curriculumRepository.findById(CURRICULUM_ID)).thenReturn(Optional.of(activeCurriculum));
            when(curriculumMapper.toResponse(activeCurriculum)).thenReturn(new CurriculumResponse());

            CurriculumResponse result = service.restore(CURRICULUM_ID, emptyRequest, USER_ID);

            assertThat(result).isNotNull();
            verify(activeCurriculum, never()).restore(any());
            verify(curriculumRepository, never()).saveAndFlush(any());
            verifyNoInteractions(audit);
        }
    }

    @Nested
    class PreconditionFailures {

        @Test
        void curriculumNotFound_throws404() {
            when(curriculumRepository.findById(CURRICULUM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.restore(CURRICULUM_ID, emptyRequest, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Curriculum not found");
        }

        @Test
        void gradeSubjectNotFound_throws404() {
            when(curriculumRepository.findById(CURRICULUM_ID)).thenReturn(Optional.of(deletedCurriculum));
            when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(GRADE_SUBJECT_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.restore(CURRICULUM_ID, emptyRequest, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("ProgramGradeSubject not found");
        }

        @Test
        void programNotFound_throws404() {
            when(curriculumRepository.findById(CURRICULUM_ID)).thenReturn(Optional.of(deletedCurriculum));
            when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(GRADE_SUBJECT_ID)).thenReturn(Optional.of(pgs));
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.restore(CURRICULUM_ID, emptyRequest, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Program not found");
        }

        @Test
        void uniqueConstraintViolation_throws409() {
            when(curriculumRepository.findById(CURRICULUM_ID)).thenReturn(Optional.of(deletedCurriculum));
            when(programGradeSubjectRepository.findByIdAndIsDeletedFalse(GRADE_SUBJECT_ID)).thenReturn(Optional.of(pgs));
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(program));
            when(curriculumRepository.saveAndFlush(any())).thenThrow(DataIntegrityViolationException.class);

            assertThatThrownBy(() -> service.restore(CURRICULUM_ID, emptyRequest, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("Active curriculum already exists");
        }
    }
}
