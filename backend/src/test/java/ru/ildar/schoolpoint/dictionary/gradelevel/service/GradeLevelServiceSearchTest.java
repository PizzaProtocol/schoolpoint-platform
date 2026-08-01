package ru.ildar.schoolpoint.dictionary.gradelevel.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.common.code.CodeGenerator;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.convention.GradeLevelCodeConvention;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.mapper.GradeLevelMapper;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GradeLevelServiceSearchTest {

    private static final Long ES_ID = 1L;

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

    private GradeLevelService service;

    @BeforeEach
    void setUp() {
        service = new GradeLevelService(
                repository, mapper, educationSystemRepository,
                programGradeRepository, programGradeSubjectRepository,
                audit, codeGenerator, gradeLevelCodeConvention);
    }

    @Test
    void searchWithoutFiltersReturnsPage() {
        PageRequest pageable = PageRequest.of(0, 10);
        EducationSystemEntity es = new EducationSystemEntity("RUSSIA", "Россия", null, 0L);
        GradeLevelEntity entity1 = new GradeLevelEntity("GRADE_1", "1 класс", null, es, 1, 0L);
        GradeLevelEntity entity2 = new GradeLevelEntity("GRADE_2", "2 класс", null, es, 2, 0L);

        when(repository.search(null, null, null, pageable))
                .thenReturn(new PageImpl<>(List.of(entity1, entity2), pageable, 2));
        when(mapper.toResponse(any())).thenReturn(mock(GradeLevelResponse.class));

        Page<GradeLevelResponse> result = service.search(null, null, null, pageable);

        assertThat(result.getContent()).hasSize(2);
    }

    @Test
    void searchWithEducationSystemFilter() {
        PageRequest pageable = PageRequest.of(0, 10);
        when(repository.search(ES_ID, null, null, pageable))
                .thenReturn(Page.empty(pageable));

        Page<GradeLevelResponse> result = service.search(ES_ID, null, null, pageable);

        assertThat(result.getContent()).isEmpty();
    }

    @Test
    void searchWithNameFilter() {
        PageRequest pageable = PageRequest.of(0, 10);
        when(repository.search(null, "1 класс", null, pageable))
                .thenReturn(Page.empty(pageable));

        Page<GradeLevelResponse> result = service.search(null, "1 класс", null, pageable);

        assertThat(result.getContent()).isEmpty();
    }

    @Test
    void searchWithActiveFilter() {
        PageRequest pageable = PageRequest.of(0, 10);
        when(repository.search(null, null, true, pageable))
                .thenReturn(Page.empty(pageable));

        Page<GradeLevelResponse> result = service.search(null, null, true, pageable);

        assertThat(result.getContent()).isEmpty();
    }
}
