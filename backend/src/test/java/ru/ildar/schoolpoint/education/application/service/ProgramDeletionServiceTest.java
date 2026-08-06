package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProgramDeletionServiceTest {

    @Mock
    private EducationProgramRepository programRepository;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private EducationTopicRepository topicRepository;
    @Mock
    private EducationLessonRepository lessonRepository;
    @Mock
    private EducationActivityRepository activityRepository;

    private ProgramDeletionService service;

    private static final Long PROGRAM_ID = 1L;
    private static final Long GRADE_ID = 10L;
    private static final Long SUBJECT_ID = 100L;
    private static final Long TOPIC_ID = 1000L;
    private static final Long LESSON_ID = 10000L;

    @BeforeEach
    void setUp() {
        service = new ProgramDeletionService(
                programRepository, programGradeRepository, programGradeSubjectRepository,
                topicRepository, lessonRepository, activityRepository);
    }

    private Program draftProgram() {
        Program program = mock(Program.class);
        when(program.getId()).thenReturn(PROGRAM_ID);
        when(program.isPublished()).thenReturn(false);
        return program;
    }

    private Program publishedProgram() {
        Program program = mock(Program.class);
        when(program.isPublished()).thenReturn(true);
        return program;
    }

    private void stubFullHierarchy() {
        ProgramGrade grade = mock(ProgramGrade.class);
        when(grade.getId()).thenReturn(GRADE_ID);
        ProgramGradeSubject subject = mock(ProgramGradeSubject.class);
        when(subject.getId()).thenReturn(SUBJECT_ID);
        Topic topic = mock(Topic.class);
        when(topic.getId()).thenReturn(TOPIC_ID);
        Lesson lesson = mock(Lesson.class);
        when(lesson.getId()).thenReturn(LESSON_ID);

        when(programGradeRepository.findByProgramId(PROGRAM_ID)).thenReturn(List.of(grade));
        when(programGradeSubjectRepository.findByProgramGradeIdIn(List.of(GRADE_ID)))
                .thenReturn(List.of(subject));
        when(topicRepository.findByProgramGradeSubjectIdIn(List.of(SUBJECT_ID)))
                .thenReturn(List.of(topic));
        when(lessonRepository.findByTopicIdIn(List.of(TOPIC_ID)))
                .thenReturn(List.of(lesson));
    }

    @Test
    void deletePublishedProgram_throws409WithExpectedCode() {
        Program published = publishedProgram();

        assertThatThrownBy(() -> service.delete(published))
                .isInstanceOf(ConflictException.class)
                .hasMessage("Published programs cannot be deleted. Archive the program or create a draft.")
                .extracting("code")
                .isEqualTo(ProgramDeletionService.PROGRAM_DELETE_PUBLISHED_FORBIDDEN);

        verify(programRepository, never()).hardDeleteById(PROGRAM_ID);
        verify(programGradeRepository, never()).deleteAllByProgramId(PROGRAM_ID);
        verify(programRepository, never()).clearCopiedFromReferences(PROGRAM_ID);
    }

    @Test
    void deleteDraftProgram_cascadesWholeHierarchy() {
        stubFullHierarchy();
        Program draft = draftProgram();

        service.delete(draft);

        verify(activityRepository).deleteByLessonIdIn(List.of(LESSON_ID));
        verify(lessonRepository).deleteByTopicIdIn(List.of(TOPIC_ID));
        verify(topicRepository).deleteByProgramGradeSubjectIdIn(List.of(SUBJECT_ID));
        verify(programGradeSubjectRepository).deleteByProgramGradeIdIn(List.of(GRADE_ID));
        verify(programGradeRepository).deleteAllByProgramId(PROGRAM_ID);
        verify(programRepository).clearCopiedFromReferences(PROGRAM_ID);
        verify(programRepository).hardDeleteById(PROGRAM_ID);
    }

    @Test
    void deleteArchivedProgram_cascadesWholeHierarchy() {
        stubFullHierarchy();
        Program archived = draftProgram();

        service.delete(archived);

        verify(activityRepository).deleteByLessonIdIn(List.of(LESSON_ID));
        verify(lessonRepository).deleteByTopicIdIn(List.of(TOPIC_ID));
        verify(topicRepository).deleteByProgramGradeSubjectIdIn(List.of(SUBJECT_ID));
        verify(programGradeSubjectRepository).deleteByProgramGradeIdIn(List.of(GRADE_ID));
        verify(programGradeRepository).deleteAllByProgramId(PROGRAM_ID);
        verify(programRepository).clearCopiedFromReferences(PROGRAM_ID);
        verify(programRepository).hardDeleteById(PROGRAM_ID);
    }

    @Test
    void deleteEmptyDraftProgram_deletesProgramOnly() {
        Program draft = draftProgram();
        when(programGradeRepository.findByProgramId(PROGRAM_ID)).thenReturn(List.of());

        service.delete(draft);

        verify(programGradeSubjectRepository, never()).findByProgramGradeIdIn(java.util.List.of());
        verify(programGradeSubjectRepository, never()).deleteByProgramGradeIdIn(java.util.List.of());
        verify(programGradeRepository, never()).deleteAllByProgramId(PROGRAM_ID);
        verify(activityRepository, never()).deleteByLessonIdIn(java.util.List.of());
        verify(programRepository).clearCopiedFromReferences(PROGRAM_ID);
        verify(programRepository).hardDeleteById(PROGRAM_ID);
        assertThat(draft.getId()).isEqualTo(PROGRAM_ID);
    }
}
