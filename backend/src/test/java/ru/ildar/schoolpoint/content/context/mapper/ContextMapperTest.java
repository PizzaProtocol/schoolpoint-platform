package ru.ildar.schoolpoint.content.context.mapper;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.content.context.dto.ProgramContextResponse;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramStatus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ContextMapperTest {

    private final ContextMapper mapper = new ContextMapperImpl();

    @Test
    void mapsStatusToDraftWhenNotArchivedAndNotPublished() {
        Program program = program(false, false);

        ProgramContextResponse response = mapper.toProgramResponse(program);

        assertThat(response.status()).isEqualTo(ProgramStatus.DRAFT);
    }

    @Test
    void mapsStatusToPublishedWhenPublishedVersionPresent() {
        Program program = program(false, true);

        ProgramContextResponse response = mapper.toProgramResponse(program);

        assertThat(response.status()).isEqualTo(ProgramStatus.PUBLISHED);
    }

    @Test
    void mapsStatusToArchivedWhenArchived() {
        Program program = program(true, false);

        ProgramContextResponse response = mapper.toProgramResponse(program);

        assertThat(response.status()).isEqualTo(ProgramStatus.ARCHIVED);
    }

    private Program program(boolean archived, boolean published) {
        Program program = mock(Program.class);
        when(program.getTitle()).thenReturn("Program");
        when(program.isArchived()).thenReturn(archived);
        when(program.isPublished()).thenReturn(published);
        when(program.getStatus()).thenAnswer(invocation -> {
            if (archived) return ProgramStatus.ARCHIVED;
            if (published) return ProgramStatus.PUBLISHED;
            return ProgramStatus.DRAFT;
        });
        return program;
    }
}