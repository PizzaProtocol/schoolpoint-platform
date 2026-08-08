package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class EditableStructureResolverTest {

    @Mock
    private EducationProgramRepository programRepository;
    @Mock
    private ProgramDraftFactory programDraftFactory;

    private EditableStructureResolver resolver;

    private static final Long USER_ID = 1L;
    private static final Long SOURCE_PROGRAM_ID = 10L;
    private static final Long DRAFT_PROGRAM_ID = 20L;

    @BeforeEach
    void setUp() {
        resolver = new EditableStructureResolver(programRepository, programDraftFactory);
    }

    // ─── Helpers ──────────────────────────────────────────────────────

    private Program draftProgram() {
        Program p = mock(Program.class);
        when(p.getId()).thenReturn(DRAFT_PROGRAM_ID);
        when(p.isPublished()).thenReturn(false);
        when(p.isArchived()).thenReturn(false);
        return p;
    }

    private Program publishedProgram() {
        Program p = mock(Program.class);
        when(p.getId()).thenReturn(SOURCE_PROGRAM_ID);
        when(p.isPublished()).thenReturn(true);
        when(p.isArchived()).thenReturn(false);
        return p;
    }

    private Program draftOnlyProgram() {
        Program p = mock(Program.class);
        when(p.getId()).thenReturn(SOURCE_PROGRAM_ID);
        when(p.isPublished()).thenReturn(false);
        when(p.isArchived()).thenReturn(false);
        return p;
    }

    private Program archivedProgram() {
        Program p = mock(Program.class);
        when(p.getId()).thenReturn(SOURCE_PROGRAM_ID);
        when(p.isPublished()).thenReturn(false);
        when(p.isArchived()).thenReturn(true);
        return p;
    }

    // ─── resolveProgram ───────────────────────────────────────────────

    @Test
    void resolveProgram_draftProgram_returnsOriginal() {
        Program source = draftOnlyProgram();

        Program result = resolver.resolveProgram(source, USER_ID);

        assertThat(result).isSameAs(source);
        verify(programRepository, never()).findActiveDraftForUpdate(any());
        verify(programDraftFactory, never()).createDraft(any(), any());
    }

    @Test
    void resolveProgram_publishedProgram_createsDraft() {
        Program source = publishedProgram();
        Program draft = draftProgram();

        when(programRepository.findActiveDraftForUpdate(SOURCE_PROGRAM_ID))
                .thenReturn(Optional.empty());
        when(programDraftFactory.createDraft(source, USER_ID)).thenReturn(draft);

        Program result = resolver.resolveProgram(source, USER_ID);

        assertThat(result).isSameAs(draft);
        verify(programRepository).findActiveDraftForUpdate(SOURCE_PROGRAM_ID);
        verify(programDraftFactory).createDraft(source, USER_ID);
    }

    @Test
    void resolveProgram_publishedProgram_existingDraft_returnsDraft() {
        Program source = publishedProgram();
        Program draft = draftProgram();

        when(programRepository.findActiveDraftForUpdate(SOURCE_PROGRAM_ID))
                .thenReturn(Optional.of(draft));

        Program result = resolver.resolveProgram(source, USER_ID);

        assertThat(result).isSameAs(draft);
        verify(programDraftFactory, never()).createDraft(any(), any());
    }

    @Test
    void resolveProgram_archivedProgram_throws409() {
        Program source = archivedProgram();

        assertThatThrownBy(() -> resolver.resolveProgram(source, USER_ID))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("archived");
    }

    // ─── Concurrency (draft creation) ─────────────────────────────────

    @Test
    void resolveProgram_twoCallsSameSource_createsDraftOnlyOnce() {
        Program source = publishedProgram();
        Program draft = draftProgram();

        when(programRepository.findActiveDraftForUpdate(SOURCE_PROGRAM_ID))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(draft));

        resolver.resolveProgram(source, USER_ID);
        resolver.resolveProgram(source, USER_ID);

        verify(programDraftFactory, times(1)).createDraft(source, USER_ID);
    }
}
