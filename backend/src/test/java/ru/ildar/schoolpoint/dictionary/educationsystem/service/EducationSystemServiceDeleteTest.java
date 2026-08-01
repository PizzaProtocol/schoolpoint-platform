package ru.ildar.schoolpoint.dictionary.educationsystem.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.educationsystem.statistics.EducationSystemStatisticsService;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EducationSystemServiceDeleteTest {

    @Mock
    private EducationSystemRepository repository;
    @Mock
    private EducationSystemStatisticsService statisticsService;
    @Mock
    private EducationProgramRepository programRepository;

    private EducationSystemService service;

    private static final Long USER_ID = 1L;
    private static final Long SYSTEM_ID = 100L;

    private EducationSystemEntity entity;

    @BeforeEach
    void setUp() {
        service = new EducationSystemService(repository, statisticsService, programRepository);

        entity = mock(EducationSystemEntity.class);
    }

    @Test
    void deleteWithoutPrograms() {
        when(repository.findByIdAndIsDeletedFalse(SYSTEM_ID)).thenReturn(Optional.of(entity));
        when(programRepository.existsByEducationSystemIdAndIsDeletedFalse(SYSTEM_ID)).thenReturn(false);
        when(repository.save(entity)).thenReturn(entity);

        service.delete(SYSTEM_ID, USER_ID);

        verify(entity).markDeleted(USER_ID);
        verify(repository).save(entity);
    }

    @Test
    void deleteWithPrograms_throws409() {
        when(repository.findByIdAndIsDeletedFalse(SYSTEM_ID)).thenReturn(Optional.of(entity));
        when(programRepository.existsByEducationSystemIdAndIsDeletedFalse(SYSTEM_ID)).thenReturn(true);

        assertThatThrownBy(() -> service.delete(SYSTEM_ID, USER_ID))
                .isInstanceOf(ResourceHasActiveChildrenException.class)
                .hasMessageContaining("active programs")
                .satisfies(ex -> {
                    ResourceHasActiveChildrenException children = (ResourceHasActiveChildrenException) ex;
                    assertThat(children.getResource()).isEqualTo("EducationSystem");
                    assertThat(children.getChildResource()).isEqualTo("Program");
                });

        verify(repository, never()).save(any());
    }

    @Test
    void deleteNonExistentSystem_throws404() {
        when(repository.findByIdAndIsDeletedFalse(SYSTEM_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.delete(SYSTEM_ID, USER_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("Education system with id");

        verify(repository, never()).save(any());
    }
}
