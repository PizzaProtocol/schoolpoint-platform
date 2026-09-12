package ru.ildar.schoolpoint.education.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.ExerciseUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;
import ru.ildar.schoolpoint.education.application.service.ExerciseCommandService;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.*;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("Exercise Topic-Subject Consistency Validation")
class ExerciseTopicSubjectConsistencyTest {

    @Mock
    private ExercisePersistencePort exercisePersistencePort;
    @Mock
    private TopicPersistencePort topicPersistencePort;
    @Mock
    private SubjectRepository subjectRepository;
    @Mock
    private ExerciseMapper exerciseMapper;
    @Mock
    private SchoolContext schoolContext;
    @Mock
    private PermissionResolver permissionResolver;
    @Mock
    private ExerciseGradeRepository exerciseGradeRepository;
    @Mock
    private ExerciseTopicRepository exerciseTopicRepository;
    @Mock
    private ExerciseTagRepository exerciseTagRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private ProgramGradeRepository programGradeRepository;
    @Mock
    private TagRepository tagRepository;

    private ExerciseCommandService commandService;

    private static final Long SCHOOL_ID = 100L;
    private static final Long USER_ID = 10L;
    private static final Long EXERCISE_ID = 1001L;
    private static final Long SUBJECT_ID = 3001L;
    private static final Long DIFFERENT_SUBJECT_ID = 3002L;
    private static final Long TOPIC_ID = 2001L;

    @BeforeEach
    void setUp() {
        commandService = new ExerciseCommandService(
                exercisePersistencePort, topicPersistencePort,
                subjectRepository, exerciseMapper, schoolContext, permissionResolver,
                exerciseGradeRepository, exerciseTopicRepository, exerciseTagRepository,
                programGradeSubjectRepository, programGradeRepository, tagRepository);
    }

    private void stubSchoolContext() {
        SchoolContextData schoolData = mock(SchoolContextData.class);
        lenient().when(schoolData.id()).thenReturn(SCHOOL_ID);
        lenient().when(schoolContext.getCurrent()).thenReturn(Optional.of(schoolData));
    }

    private Exercise mockExerciseWithSubject(Long subjectId) {
        Exercise exercise = mock(Exercise.class);
        lenient().when(exercise.getId()).thenReturn(EXERCISE_ID);
        lenient().when(exercise.getSchoolId()).thenReturn(SCHOOL_ID);
        lenient().when(exercise.getStatus()).thenReturn(ExerciseStatus.DRAFT);
        lenient().when(exercise.getCreatedBy()).thenReturn(USER_ID);
        lenient().when(exercise.getSubjectId()).thenReturn(subjectId);
        lenient().when(exercise.isDeleted()).thenReturn(false);
        lenient().when(exercise.getVersion()).thenReturn(1L);
        return exercise;
    }

    private Topic mockTopicWithSubject(Long subjectId) {
        Topic topic = mock(Topic.class);
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        SubjectEntity subject = mock(SubjectEntity.class);
        lenient().when(subject.getId()).thenReturn(subjectId);
        lenient().when(pgs.getSubject()).thenReturn(subject);
        lenient().when(topic.getProgramGradeSubject()).thenReturn(pgs);
        return topic;
    }

    @Test
    @DisplayName("Topic with matching subject is allowed")
    void topicWithMatchingSubjectAllowed() {
        stubSchoolContext();
        Exercise exercise = mockExerciseWithSubject(SUBJECT_ID);
        when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                .thenReturn(Optional.of(exercise));
        when(exercisePersistencePort.save(any())).thenReturn(exercise);
        when(exerciseMapper.toResponse(any())).thenReturn(mock(ru.ildar.schoolpoint.education.application.dto.ExerciseResponse.class));

        Topic topic = mockTopicWithSubject(SUBJECT_ID);
        lenient().when(topicPersistencePort.findByIdAndSchoolId(TOPIC_ID, null))
                .thenReturn(Optional.empty());
        when(topicPersistencePort.findByIdAndSchoolId(TOPIC_ID, SCHOOL_ID))
                .thenReturn(Optional.of(topic));
        when(subjectRepository.findById(SUBJECT_ID)).thenReturn(Optional.of(mock(SubjectEntity.class)));
        when(exerciseTopicRepository.findTopicIdsByExerciseId(EXERCISE_ID))
                .thenReturn(java.util.Collections.emptyList());

        ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                "Updated", "Desc", "QUIZ", 10, 30, TOPIC_ID, SUBJECT_ID, null, null, null, 1L,
                null, null, java.util.Collections.emptyList(), null);

        commandService.update(EXERCISE_ID, request, null, USER_ID);

        verify(exercisePersistencePort).save(any());
    }

    @Test
    @DisplayName("Topic with different subject is rejected")
    void topicWithDifferentSubjectRejected() {
        stubSchoolContext();
        Exercise exercise = mockExerciseWithSubject(SUBJECT_ID);
        when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                .thenReturn(Optional.of(exercise));
        when(subjectRepository.findById(SUBJECT_ID)).thenReturn(Optional.of(mock(SubjectEntity.class)));

        Topic topic = mockTopicWithSubject(DIFFERENT_SUBJECT_ID);
        lenient().when(topicPersistencePort.findByIdAndSchoolId(TOPIC_ID, null))
                .thenReturn(Optional.empty());
        when(topicPersistencePort.findByIdAndSchoolId(TOPIC_ID, SCHOOL_ID))
                .thenReturn(Optional.of(topic));

        ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                "Updated", "Desc", "QUIZ", 10, 30, TOPIC_ID, SUBJECT_ID, null, null, null, 1L,
                null, null, java.util.Collections.emptyList(), null);

        assertThatThrownBy(() -> commandService.update(EXERCISE_ID, request, null, USER_ID))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Topic does not belong to the Exercise's subject");
    }

    @Test
    @DisplayName("Null subjectId skips consistency check")
    void nullSubjectIdSkipsConsistencyCheck() {
        stubSchoolContext();
        Exercise exercise = mockExerciseWithSubject(null);
        when(exercisePersistencePort.findByIdAndSchoolId(EXERCISE_ID, SCHOOL_ID))
                .thenReturn(Optional.of(exercise));
        when(exercisePersistencePort.save(any())).thenReturn(exercise);
        when(exerciseMapper.toResponse(any())).thenReturn(mock(ru.ildar.schoolpoint.education.application.dto.ExerciseResponse.class));
        when(exerciseTopicRepository.findTopicIdsByExerciseId(EXERCISE_ID))
                .thenReturn(java.util.Collections.emptyList());
        when(topicPersistencePort.findByIdAndSchoolId(TOPIC_ID, SCHOOL_ID))
                .thenReturn(Optional.of(mock(Topic.class)));

        ExerciseUpdateRequest request = new ExerciseUpdateRequest(
                "Updated", "Desc", "QUIZ", 10, 30, TOPIC_ID, null, null, null, null, 1L,
                null, null, java.util.Collections.emptyList(), null);

        commandService.update(EXERCISE_ID, request, null, USER_ID);

        verify(exercisePersistencePort).save(any());
    }
}
