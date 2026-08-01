package ru.ildar.schoolpoint.curriculum.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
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
class CurriculumServiceLifecycleTest {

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

    private static final Long USER_ID = 1L;
    private static final Long CURRICULUM_ID = 100L;

    private Program program;
    private ProgramGrade programGrade;
    private ProgramGradeSubject pgs;
    private Curriculum draftCurriculum;
    private Curriculum publishedCurriculum;
    private Curriculum archivedCurriculum;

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

        program = mock(Program.class);
        lenient().when(program.isDeleted()).thenReturn(false);

        programGrade = mock(ProgramGrade.class);
        lenient().when(programGrade.getProgram()).thenReturn(program);
        lenient().when(programGrade.isDeleted()).thenReturn(false);

        pgs = mock(ProgramGradeSubject.class);
        lenient().when(pgs.getProgramGrade()).thenReturn(programGrade);
        lenient().when(pgs.isDeleted()).thenReturn(false);

        draftCurriculum = mock(Curriculum.class);
        lenient().when(draftCurriculum.getId()).thenReturn(CURRICULUM_ID);
        lenient().when(draftCurriculum.getProgramGradeSubject()).thenReturn(pgs);
        lenient().when(draftCurriculum.getTitle()).thenReturn("Draft Curriculum");
        lenient().when(draftCurriculum.getStatus()).thenReturn(CurriculumStatus.DRAFT);

        publishedCurriculum = mock(Curriculum.class);
        lenient().when(publishedCurriculum.getId()).thenReturn(CURRICULUM_ID);
        lenient().when(publishedCurriculum.getProgramGradeSubject()).thenReturn(pgs);
        lenient().when(publishedCurriculum.getTitle()).thenReturn("Published Curriculum");
        lenient().when(publishedCurriculum.getStatus()).thenReturn(CurriculumStatus.PUBLISHED);

        archivedCurriculum = mock(Curriculum.class);
        lenient().when(archivedCurriculum.getId()).thenReturn(CURRICULUM_ID);
        lenient().when(archivedCurriculum.getProgramGradeSubject()).thenReturn(pgs);
        lenient().when(archivedCurriculum.getTitle()).thenReturn("Archived Curriculum");
        lenient().when(archivedCurriculum.getStatus()).thenReturn(CurriculumStatus.ARCHIVED);
    }

    @Nested
    class PublishHappyPath {

        @Test
        void publishDraftCurriculumWithTopics() {
            when(curriculumRepository.findByIdAndIsDeletedFalse(CURRICULUM_ID))
                    .thenReturn(Optional.of(draftCurriculum));
            when(topicRepository.countByCurriculumIdAndIsDeletedFalse(CURRICULUM_ID)).thenReturn(3L);
            when(curriculumRepository.save(draftCurriculum)).thenReturn(draftCurriculum);

            CurriculumResponse expected = new CurriculumResponse();
            expected.setId(CURRICULUM_ID);
            when(curriculumMapper.toResponse(draftCurriculum)).thenReturn(expected);

            CurriculumResponse result = service.publish(CURRICULUM_ID, USER_ID);

            assertThat(result.getId()).isEqualTo(CURRICULUM_ID);
            verify(draftCurriculum).publish(USER_ID);
            verify(curriculumRepository).save(draftCurriculum);
            verify(curriculumMapper).toResponse(draftCurriculum);
            verify(auditDsl).custom(
                    eq(AuditEventType.CURRICULUM_PUBLISHED),
                    eq("CURRICULUM"),
                    eq(String.valueOf(CURRICULUM_ID)),
                    eq("Draft Curriculum"),
                    any()
            );
            verify(auditDsl).commit();
        }
    }

    @Nested
    class PublishPreconditionFailures {

        @Test
        void publishCurriculumWithoutTopics_throws409() {
            when(curriculumRepository.findByIdAndIsDeletedFalse(CURRICULUM_ID))
                    .thenReturn(Optional.of(draftCurriculum));
            when(topicRepository.countByCurriculumIdAndIsDeletedFalse(CURRICULUM_ID)).thenReturn(0L);

            assertThatThrownBy(() -> service.publish(CURRICULUM_ID, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("without topics");

            verify(curriculumRepository, never()).save(any());
            verify(curriculumMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }

        @Test
        void publishPublishedCurriculum_throwsBusinessException() {
            when(curriculumRepository.findByIdAndIsDeletedFalse(CURRICULUM_ID))
                    .thenReturn(Optional.of(publishedCurriculum));

            assertThatThrownBy(() -> service.publish(CURRICULUM_ID, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("already published");

            verify(curriculumRepository, never()).save(any());
            verify(curriculumMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }

        @Test
        void publishArchivedCurriculum_throwsBusinessException() {
            when(curriculumRepository.findByIdAndIsDeletedFalse(CURRICULUM_ID))
                    .thenReturn(Optional.of(archivedCurriculum));

            assertThatThrownBy(() -> service.publish(CURRICULUM_ID, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Cannot publish archived curriculum");

            verify(curriculumRepository, never()).save(any());
            verify(curriculumMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }

        @Test
        void publishWithDeletedProgramGrade_throws404() {
            when(curriculumRepository.findByIdAndIsDeletedFalse(CURRICULUM_ID))
                    .thenReturn(Optional.of(draftCurriculum));
            when(programGrade.isDeleted()).thenReturn(true);

            assertThatThrownBy(() -> service.publish(CURRICULUM_ID, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Curriculum not found");

            verifyNoInteractions(audit);
        }
    }

    @Nested
    class DeleteHappyPath {

        @Test
        void deleteDraftCurriculum() {
            when(curriculumRepository.findByIdAndIsDeletedFalse(CURRICULUM_ID))
                    .thenReturn(Optional.of(draftCurriculum));
            when(curriculumRepository.save(draftCurriculum)).thenReturn(draftCurriculum);

            service.delete(CURRICULUM_ID, USER_ID);

            verify(draftCurriculum).markDeleted(USER_ID);
            verify(curriculumRepository).save(draftCurriculum);
            verify(auditDsl).custom(
                    eq(AuditEventType.CURRICULUM_DELETED),
                    eq("CURRICULUM"),
                    eq(String.valueOf(CURRICULUM_ID)),
                    eq("Draft Curriculum"),
                    any()
            );
            verify(auditDsl).commit();
        }

        @Test
        void deleteArchivedCurriculum() {
            when(curriculumRepository.findByIdAndIsDeletedFalse(CURRICULUM_ID))
                    .thenReturn(Optional.of(archivedCurriculum));
            when(curriculumRepository.save(archivedCurriculum)).thenReturn(archivedCurriculum);

            service.delete(CURRICULUM_ID, USER_ID);

            verify(archivedCurriculum).markDeleted(USER_ID);
            verify(curriculumRepository).save(archivedCurriculum);
            verify(auditDsl).commit();
        }
    }

    @Nested
    class DeletePreconditionFailures {

        @Test
        void deletePublishedCurriculum_throws409() {
            when(curriculumRepository.findByIdAndIsDeletedFalse(CURRICULUM_ID))
                    .thenReturn(Optional.of(publishedCurriculum));

            assertThatThrownBy(() -> service.delete(CURRICULUM_ID, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("published");

            verify(curriculumRepository, never()).save(any());
            verifyNoInteractions(audit);
        }

        @Test
        void deleteNonExistentCurriculum_throws404() {
            when(curriculumRepository.findByIdAndIsDeletedFalse(CURRICULUM_ID))
                    .thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.delete(CURRICULUM_ID, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Curriculum not found");

            verifyNoInteractions(audit);
        }

        @Test
        void deleteCurriculumWithTopics_throws409() {
            when(curriculumRepository.findByIdAndIsDeletedFalse(CURRICULUM_ID))
                    .thenReturn(Optional.of(draftCurriculum));
            when(topicRepository.existsByCurriculumIdAndIsDeletedFalse(CURRICULUM_ID)).thenReturn(true);

            assertThatThrownBy(() -> service.delete(CURRICULUM_ID, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("active topics");

            verify(curriculumRepository, never()).save(any());
            verifyNoInteractions(audit);
        }
    }
}
