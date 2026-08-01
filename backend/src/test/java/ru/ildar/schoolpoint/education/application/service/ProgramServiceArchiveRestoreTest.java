package ru.ildar.schoolpoint.education.application.service;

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
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.education.application.dto.ProgramCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.ProgramMapper;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationCurriculumRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.mapper.GradeLevelMapper;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProgramServiceArchiveRestoreTest {

    @Mock
    private EducationProgramRepository programRepository;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private EducationCurriculumRepository curriculumRepository;
    @Mock
    private EducationSystemRepository educationSystemRepository;
    @Mock
    private GradeLevelRepository gradeLevelRepository;
    @Mock
    private SubjectRepository subjectRepository;
    @Mock
    private ProgramMapper programMapper;
    @Mock
    private GradeLevelMapper gradeLevelMapper;
    @Mock
    private Audit audit;

    private ProgramService service;

    private static final Long USER_ID = 1L;
    private static final Long PROGRAM_ID = 100L;

    private Program activeProgram;
    private Program archivedProgram;
    private Program deletedProgram;
    private Program deletedAndArchivedProgram;
    private ProgramGrade grade;
    private GradeLevelEntity gradeLevel;

    private AuditDsl auditDsl;

    @BeforeEach
    void setUp() {
        service = new ProgramService(
                programRepository, programGradeRepository, programGradeSubjectRepository,
                curriculumRepository,
                educationSystemRepository, gradeLevelRepository, gradeLevelMapper,
                subjectRepository, programMapper, audit
        );

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);

        gradeLevel = mock(GradeLevelEntity.class);
        lenient().when(gradeLevel.getName()).thenReturn("Grade 1");

        grade = mock(ProgramGrade.class);
        lenient().when(grade.getId()).thenReturn(1L);
        lenient().when(grade.getGradeLevel()).thenReturn(gradeLevel);

        activeProgram = mock(Program.class);
        lenient().when(activeProgram.getId()).thenReturn(PROGRAM_ID);
        lenient().when(activeProgram.getTitle()).thenReturn("Active Program");
        lenient().when(activeProgram.isDeleted()).thenReturn(false);
        lenient().when(activeProgram.isArchived()).thenReturn(false);

        archivedProgram = mock(Program.class);
        lenient().when(archivedProgram.getId()).thenReturn(PROGRAM_ID);
        lenient().when(archivedProgram.getTitle()).thenReturn("Archived Program");
        lenient().when(archivedProgram.isDeleted()).thenReturn(false);
        lenient().when(archivedProgram.isArchived()).thenReturn(true);
        lenient().doCallRealMethod().when(archivedProgram).update(any(), any(), any(), any(), anyLong());
        lenient().doCallRealMethod().when(archivedProgram).publish(any(), anyLong());
        lenient().doCallRealMethod().when(archivedProgram).changeEducationSystem(any(), anyLong());

        deletedProgram = mock(Program.class);
        lenient().when(deletedProgram.getId()).thenReturn(PROGRAM_ID);
        lenient().when(deletedProgram.getTitle()).thenReturn("Deleted Program");
        lenient().when(deletedProgram.isDeleted()).thenReturn(true);
        lenient().when(deletedProgram.isArchived()).thenReturn(false);

        deletedAndArchivedProgram = mock(Program.class);
        lenient().when(deletedAndArchivedProgram.getId()).thenReturn(PROGRAM_ID);
        lenient().when(deletedAndArchivedProgram.getTitle()).thenReturn("Deleted & Archived Program");
        lenient().when(deletedAndArchivedProgram.isDeleted()).thenReturn(true);
        lenient().when(deletedAndArchivedProgram.isArchived()).thenReturn(true);
    }

    // ========= archive() =========

    @Nested
    class ArchiveHappyPath {

        @Test
        void archiveActiveProgramWithoutDependencies() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.of(activeProgram));
            when(programGradeSubjectRepository.existsByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(false);
            when(programRepository.save(activeProgram)).thenReturn(activeProgram);

            ProgramResponse expected = new ProgramResponse();
            expected.setId(PROGRAM_ID);
            when(programMapper.toResponse(activeProgram)).thenReturn(expected);

            ProgramResponse result = service.archive(PROGRAM_ID, USER_ID);

            assertThat(result.getId()).isEqualTo(PROGRAM_ID);
            verify(activeProgram).archive(USER_ID);
            verify(programRepository).save(activeProgram);
            verify(programMapper).toResponse(activeProgram);
            verify(auditDsl).commit();
        }

        @Test
        void recordsArchiveAuditEvent() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.of(activeProgram));
            when(programGradeSubjectRepository.existsByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(false);
            when(programRepository.save(activeProgram)).thenReturn(activeProgram);
            when(programMapper.toResponse(any())).thenReturn(new ProgramResponse());

            service.archive(PROGRAM_ID, USER_ID);

            verify(auditDsl).custom(
                    eq(AuditEventType.PROGRAM_ARCHIVED),
                    eq("PROGRAM"),
                    eq(String.valueOf(PROGRAM_ID)),
                    eq("Active Program"),
                    any()
            );
            verify(auditDsl).by(eq(USER_ID), isNull(), isNull(), isNull());
            verify(auditDsl).commit();
        }
    }

    @Nested
    class ArchiveIdempotency {

        @Test
        void archiveAlreadyArchivedProgram_returnsCurrentState() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.of(archivedProgram));
            when(programMapper.toResponse(archivedProgram)).thenReturn(new ProgramResponse());

            ProgramResponse result = service.archive(PROGRAM_ID, USER_ID);

            assertThat(result).isNotNull();
            verify(programGradeSubjectRepository, never()).existsByProgramIdAndIsDeletedFalse(any());
            verify(curriculumRepository, never()).countByProgramIdAndStatus(any(), any());
            verify(archivedProgram, never()).archive(any());
            verify(programRepository, never()).save(any());
            verifyNoInteractions(audit);
        }
    }

    @Nested
    class ArchivePreconditionFailures {

        @Test
        void archiveDeletedProgram_throwsBusinessException() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.of(deletedProgram));

            assertThatThrownBy(() -> service.archive(PROGRAM_ID, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("already deleted");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }

        @Test
        void archiveProgramWithActiveGradeSubjects_throws409() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.of(activeProgram));
            when(programGradeSubjectRepository.existsByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(true);

            assertThatThrownBy(() -> service.archive(PROGRAM_ID, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("program grade subject");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }

        @Test
        void archiveNonExistentProgram_throws404() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.archive(PROGRAM_ID, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Program not found");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }
    }

    // ========= restore() =========

    @Nested
    class RestoreHappyPath {

        @Test
        void restoreArchivedProgram() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.of(archivedProgram));
            when(programRepository.save(archivedProgram)).thenReturn(archivedProgram);

            ProgramResponse expected = new ProgramResponse();
            expected.setId(PROGRAM_ID);
            when(programMapper.toResponse(archivedProgram)).thenReturn(expected);

            ProgramResponse result = service.restore(PROGRAM_ID, USER_ID);

            assertThat(result.getId()).isEqualTo(PROGRAM_ID);
            verify(archivedProgram).restore(USER_ID);
            verify(programRepository).save(archivedProgram);
            verify(programMapper).toResponse(archivedProgram);
            verify(auditDsl).commit();
        }

        @Test
        void restoreSoftDeletedProgram() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.of(deletedProgram));
            when(programRepository.save(deletedProgram)).thenReturn(deletedProgram);

            ProgramResponse expected = new ProgramResponse();
            expected.setId(PROGRAM_ID);
            when(programMapper.toResponse(deletedProgram)).thenReturn(expected);

            ProgramResponse result = service.restore(PROGRAM_ID, USER_ID);

            assertThat(result.getId()).isEqualTo(PROGRAM_ID);
            verify(deletedProgram).restore(USER_ID);
            verify(programRepository).save(deletedProgram);
            verify(programMapper).toResponse(deletedProgram);
            verify(auditDsl).commit();
        }

        @Test
        void restoreDeletedAndArchivedProgram() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.of(deletedAndArchivedProgram));
            when(programRepository.save(deletedAndArchivedProgram)).thenReturn(deletedAndArchivedProgram);

            ProgramResponse expected = new ProgramResponse();
            expected.setId(PROGRAM_ID);
            when(programMapper.toResponse(deletedAndArchivedProgram)).thenReturn(expected);

            ProgramResponse result = service.restore(PROGRAM_ID, USER_ID);

            assertThat(result.getId()).isEqualTo(PROGRAM_ID);
            verify(deletedAndArchivedProgram).restore(USER_ID);
            verify(programRepository).save(deletedAndArchivedProgram);
            verify(programMapper).toResponse(deletedAndArchivedProgram);
            verify(auditDsl).commit();
        }

        @Test
        void recordsRestoreAuditEvent() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.of(archivedProgram));
            when(programRepository.save(archivedProgram)).thenReturn(archivedProgram);
            when(programMapper.toResponse(any())).thenReturn(new ProgramResponse());

            service.restore(PROGRAM_ID, USER_ID);

            verify(auditDsl).custom(
                    eq(AuditEventType.PROGRAM_RESTORED),
                    eq("PROGRAM"),
                    eq(String.valueOf(PROGRAM_ID)),
                    eq("Archived Program"),
                    any()
            );
            verify(auditDsl).by(eq(USER_ID), isNull(), isNull(), isNull());
            verify(auditDsl).commit();
        }
    }

    @Nested
    class RestoreIdempotency {

        @Test
        void restoreAlreadyActiveProgram_returnsCurrentStateWithoutChanges() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.of(activeProgram));
            when(programMapper.toResponse(activeProgram)).thenReturn(new ProgramResponse());

            ProgramResponse result = service.restore(PROGRAM_ID, USER_ID);

            assertThat(result).isNotNull();
            verify(activeProgram, never()).restore(any());
            verify(programRepository, never()).save(any());
            verifyNoInteractions(audit);
        }
    }

    @Nested
    class RestorePreconditionFailures {

        @Test
        void restoreNonExistentProgram_throws404() {
            when(programRepository.findById(PROGRAM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.restore(PROGRAM_ID, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Program not found");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }
    }

    // ========= publish() =========

    @Nested
    class PublishHappyPath {

        @Test
        void publishActiveProgram() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(activeProgram));
            when(programGradeRepository.findByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(List.of(grade));
            when(programGradeSubjectRepository.existsByProgramGradeIdAndIsDeletedFalse(grade.getId())).thenReturn(true);
            when(programRepository.save(activeProgram)).thenReturn(activeProgram);

            ProgramResponse expected = new ProgramResponse();
            expected.setId(PROGRAM_ID);
            when(programMapper.toResponse(activeProgram)).thenReturn(expected);

            ProgramResponse result = service.publish(PROGRAM_ID, USER_ID);

            assertThat(result.getId()).isEqualTo(PROGRAM_ID);
            verify(activeProgram).publish(isNull(), eq(USER_ID));
            verify(programRepository).save(activeProgram);
            verify(programMapper).toResponse(activeProgram);
            verify(auditDsl).custom(
                    eq(AuditEventType.PROGRAM_PUBLISHED),
                    eq("PROGRAM"),
                    eq(String.valueOf(PROGRAM_ID)),
                    eq("Active Program"),
                    any()
            );
            verify(auditDsl).by(eq(USER_ID), isNull(), isNull(), isNull());
            verify(auditDsl).commit();
        }
    }

    @Nested
    class PublishArchivedGuard {

        @Test
        void publishArchivedProgram_throwsBusinessException() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(archivedProgram));

            assertThatThrownBy(() -> service.publish(PROGRAM_ID, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Cannot publish archived program");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }
    }

    @Nested
    class PublishPreconditionFailures {

        @Test
        void publishNonExistentProgram_throws404() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.publish(PROGRAM_ID, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Program not found");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }

        @Test
        void publishProgramWithoutGrades_throws409() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(activeProgram));
            when(programGradeRepository.findByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(List.of());

            assertThatThrownBy(() -> service.publish(PROGRAM_ID, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("without grade levels");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }

        @Test
        void publishProgramWithGradeWithoutSubjects_throws409() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(activeProgram));
            when(programGradeRepository.findByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(List.of(grade));
            when(programGradeSubjectRepository.existsByProgramGradeIdAndIsDeletedFalse(grade.getId())).thenReturn(false);

            assertThatThrownBy(() -> service.publish(PROGRAM_ID, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("has no subjects");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }
    }

    // ========= create() =========

    @Nested
    class CreatePreconditionFailures {

        @Test
        void createWithoutEducationSystem_throws409() {
            ProgramCreateRequest request = new ProgramCreateRequest(null, "Title", null, null, null);

            assertThatThrownBy(() -> service.create(request, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("without education system");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }
    }

    // ========= update() =========

    @Nested
    class UpdateHappyPath {

        @Test
        void updateActiveProgram() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(activeProgram));
            when(programRepository.save(activeProgram)).thenReturn(activeProgram);

            ProgramResponse expected = new ProgramResponse();
            expected.setId(PROGRAM_ID);
            when(programMapper.toResponse(activeProgram)).thenReturn(expected);

            ProgramUpdateRequest request = new ProgramUpdateRequest(null, "New Title", null, "New Desc", "New Goals");

            ProgramResponse result = service.update(PROGRAM_ID, request, USER_ID);

            assertThat(result.getId()).isEqualTo(PROGRAM_ID);
            verify(activeProgram).update("New Title", null, "New Desc", "New Goals", USER_ID);
            verify(activeProgram, never()).changeEducationSystem(any(), anyLong());
            verify(programRepository).save(activeProgram);
            verify(programMapper).toResponse(activeProgram);
            verify(auditDsl).custom(
                    eq(AuditEventType.PROGRAM_UPDATED),
                    eq("PROGRAM"),
                    eq(String.valueOf(PROGRAM_ID)),
                    eq("Active Program"),
                    any()
            );
            verify(auditDsl).by(eq(USER_ID), isNull(), isNull(), isNull());
            verify(auditDsl).commit();
        }
    }

    @Nested
    class UpdateArchivedGuard {

        @Test
        void updateArchivedProgram_throwsBusinessException() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(archivedProgram));

            ProgramUpdateRequest request = new ProgramUpdateRequest(null, "New Title", null, null, null);

            assertThatThrownBy(() -> service.update(PROGRAM_ID, request, USER_ID))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Cannot update archived program");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }
    }

    @Nested
    class UpdatePreconditionFailures {

        @Test
        void updateNonExistentProgram_throws404() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.empty());

            ProgramUpdateRequest request = new ProgramUpdateRequest(null, "New Title", null, null, null);

            assertThatThrownBy(() -> service.update(PROGRAM_ID, request, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Program not found");

            verify(programRepository, never()).save(any());
            verify(programMapper, never()).toResponse(any());
            verifyNoInteractions(audit);
        }
    }

    // ========= delete() =========

    @Nested
    class DeleteHappyPath {

        @Test
        void deleteActiveProgram() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(activeProgram));
            when(programRepository.save(activeProgram)).thenReturn(activeProgram);

            service.delete(PROGRAM_ID, USER_ID);

            verify(activeProgram).markDeleted(USER_ID);
            verify(programRepository).save(activeProgram);
            verify(auditDsl).custom(
                    eq(AuditEventType.PROGRAM_DELETED),
                    eq("PROGRAM"),
                    eq(String.valueOf(PROGRAM_ID)),
                    eq("Active Program"),
                    any()
            );
            verify(auditDsl).by(eq(USER_ID), isNull(), isNull(), isNull());
            verify(auditDsl).commit();
        }

        @Test
        void deleteArchivedProgram() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(archivedProgram));
            when(programRepository.save(archivedProgram)).thenReturn(archivedProgram);

            service.delete(PROGRAM_ID, USER_ID);

            verify(archivedProgram).markDeleted(USER_ID);
            verify(programRepository).save(archivedProgram);
            verify(auditDsl).custom(
                    eq(AuditEventType.PROGRAM_DELETED),
                    eq("PROGRAM"),
                    eq(String.valueOf(PROGRAM_ID)),
                    eq("Archived Program"),
                    any()
            );
            verify(auditDsl).by(eq(USER_ID), isNull(), isNull(), isNull());
            verify(auditDsl).commit();
        }
    }

    @Nested
    class DeletePreconditionFailures {

        @Test
        void deleteNonExistentProgram_throws404() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.delete(PROGRAM_ID, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Program not found");

            verify(programRepository, never()).save(any());
            verifyNoInteractions(audit);
        }

        @Test
        void deleteProgramWithActiveGrades_throws409() {
            when(programRepository.findByIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(Optional.of(activeProgram));
            when(programGradeRepository.existsByProgramIdAndIsDeletedFalse(PROGRAM_ID)).thenReturn(true);

            assertThatThrownBy(() -> service.delete(PROGRAM_ID, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("active grade levels");

            verify(programRepository, never()).save(any());
            verifyNoInteractions(audit);
        }
    }
}
