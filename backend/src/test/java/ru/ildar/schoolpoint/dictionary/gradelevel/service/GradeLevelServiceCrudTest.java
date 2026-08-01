package ru.ildar.schoolpoint.dictionary.gradelevel.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.common.code.CodeGenerator;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.convention.GradeLevelCodeConvention;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelCreateRequest;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelUpdateRequest;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.mapper.GradeLevelMapper;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.util.Optional;

import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GradeLevelServiceCrudTest {

    private static final Long USER_ID = 1L;
    private static final Long GRADE_LEVEL_ID = 100L;
    private static final Long ES_ID = 10L;
    private static final String GENERATED_CODE = "GRADE_5";
    private static final String NAME = "5 класс";
    private static final int SORT_ORDER = 5;

    @Mock
    private GradeLevelRepository repository;
    @Mock
    private GradeLevelMapper mapper;
    @Mock
    private EducationSystemRepository educationSystemRepository;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private Audit audit;
    @Mock
    private CodeGenerator codeGenerator;
    @Mock
    private GradeLevelCodeConvention gradeLevelCodeConvention;

    @Captor
    private ArgumentCaptor<GradeLevelEntity> entityCaptor;

    private GradeLevelService service;
    private AuditDsl auditDsl;

    private GradeLevelEntity activeEntity;
    private EducationSystemEntity educationSystem;
    private GradeLevelResponse response;

    @BeforeEach
    void setUp() {
        service = new GradeLevelService(
                repository, mapper, educationSystemRepository,
                programGradeRepository, programGradeSubjectRepository,
                audit, codeGenerator, gradeLevelCodeConvention);

        auditDsl = mock(AuditDsl.class);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(), any(), any(), any())).thenReturn(auditDsl);

        educationSystem = new EducationSystemEntity("RUSSIA", "Россия", null, 0L);

        activeEntity = new GradeLevelEntity(GENERATED_CODE, NAME, null, educationSystem, SORT_ORDER, USER_ID);
        ReflectionTestUtils.setField(activeEntity, "id", GRADE_LEVEL_ID);

        response = mock(GradeLevelResponse.class);
        lenient().when(mapper.toResponse(any())).thenReturn(response);
    }

    @Nested
    class Create {

        @Test
        void createsGradeLevelSuccessfully() {
            GradeLevelCreateRequest request = new GradeLevelCreateRequest(NAME, null, ES_ID, SORT_ORDER);
            when(codeGenerator.generate(eq(NAME), any(), eq(gradeLevelCodeConvention))).thenReturn(GENERATED_CODE);
            when(educationSystemRepository.findById(ES_ID)).thenReturn(Optional.of(educationSystem));
            when(repository.save(any())).thenReturn(activeEntity);

            GradeLevelResponse result = service.create(request, USER_ID);

            assertThat(result).isNotNull();
            verify(repository).save(entityCaptor.capture());
            assertThat(entityCaptor.getValue().getCode()).isEqualTo(GENERATED_CODE);
            verify(auditDsl).commit();
        }

        @Test
        void throwsOnMissingEducationSystem() {
            GradeLevelCreateRequest request = new GradeLevelCreateRequest(NAME, null, 999L, SORT_ORDER);
            when(educationSystemRepository.findById(999L)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.create(request, USER_ID))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("EducationSystem");

            verify(repository, never()).save(any());
        }
    }

    @Nested
    class Update {

        @Test
        void updatesGradeLevelSuccessfully() {
            GradeLevelUpdateRequest request = new GradeLevelUpdateRequest("Updated Name", "Description", 10, true);
            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.of(activeEntity));
            when(repository.save(any())).thenReturn(activeEntity);

            GradeLevelResponse result = service.update(GRADE_LEVEL_ID, request, USER_ID);

            assertThat(result).isNotNull();
            verify(repository).save(any());
            verify(auditDsl).commit();
        }

        @Test
        void doesNotChangeCodeOnUpdate() {
            GradeLevelUpdateRequest request = new GradeLevelUpdateRequest("Updated Name", "Description", 10, true);
            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.of(activeEntity));
            when(repository.save(any())).thenReturn(activeEntity);

            service.update(GRADE_LEVEL_ID, request, USER_ID);

            verify(repository).save(entityCaptor.capture());
            assertThat(entityCaptor.getValue().getCode()).isEqualTo(GENERATED_CODE);
        }

        @Test
        void throwsOnNotFound() {
            GradeLevelUpdateRequest request = new GradeLevelUpdateRequest("Name", null, 1, true);
            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.update(GRADE_LEVEL_ID, request, USER_ID))
                    .isInstanceOf(NotFoundException.class);

            verify(repository, never()).save(any());
        }
    }

    @Nested
    class Delete {

        @Test
        void deletesGradeLevelSuccessfully() {
            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.of(activeEntity));
            when(programGradeRepository.existsByGradeLevelIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(false);
            when(repository.save(any())).thenReturn(activeEntity);

            service.delete(GRADE_LEVEL_ID, USER_ID);

            verify(repository).save(any());
            verify(auditDsl).commit();
        }

        @Test
        void throwsWhenUsedInProgram() {
            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.of(activeEntity));
            when(programGradeRepository.existsByGradeLevelIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(true);

            assertThatThrownBy(() -> service.delete(GRADE_LEVEL_ID, USER_ID))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining("used in programs");

            verify(repository, never()).save(any());
        }

        @Test
        void throwsOnNotFound() {
            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.delete(GRADE_LEVEL_ID, USER_ID))
                    .isInstanceOf(NotFoundException.class);

            verify(repository, never()).save(any());
        }
    }

    @Nested
    class ActivateDeactivate {

        @Test
        void deactivatesGradeLevel() {
            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.of(activeEntity));
            when(repository.save(any())).thenReturn(activeEntity);

            service.deactivate(GRADE_LEVEL_ID, USER_ID);

            assertThat(activeEntity.getIsActive()).isFalse();
            verify(repository).save(any());
        }

        @Test
        void activatesGradeLevel() {
            activeEntity.deactivate(USER_ID);

            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.of(activeEntity));
            when(repository.save(any())).thenReturn(activeEntity);

            service.activate(GRADE_LEVEL_ID, USER_ID);

            assertThat(activeEntity.getIsActive()).isTrue();
            verify(repository).save(any());
        }

        @Test
        void deactivateIsIdempotent() {
            activeEntity.deactivate(USER_ID);

            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.of(activeEntity));
            when(repository.save(any())).thenReturn(activeEntity);

            service.deactivate(GRADE_LEVEL_ID, USER_ID);

            assertThat(activeEntity.getIsActive()).isFalse();
            verify(repository).save(any());
        }
    }

    @Nested
    class GetById {

        @Test
        void returnsGradeLevel() {
            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.of(activeEntity));

            GradeLevelResponse result = service.getById(GRADE_LEVEL_ID);

            assertThat(result).isNotNull();
        }

        @Test
        void throwsOnNotFound() {
            when(repository.findByIdAndIsDeletedFalse(GRADE_LEVEL_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> service.getById(GRADE_LEVEL_ID))
                    .isInstanceOf(NotFoundException.class);
        }
    }
}
