package ru.ildar.schoolpoint.assessment.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;

@Component
@RequiredArgsConstructor
public class QuestionHierarchyResolver {

    private final EducationActivityRepository activityRepository;

    public HierarchyResult resolve(Long activityId) {
        Activity activity = activityRepository.findById(activityId)
                .orElseThrow(() -> new BusinessException("Activity not found"));
        return doResolveActivity(activity);
    }

    public HierarchyResult resolve(Activity activity) {
        return doResolveActivity(activity);
    }

    public HierarchyResult resolve(Exercise exercise) {
        return doResolveExercise(exercise);
    }

    public HierarchyResult resolve(QuestionEntity question) {
        if (question.getExercise() != null) {
            return doResolveExercise(question.getExercise());
        }
        return null;
    }

    private static HierarchyResult doResolveActivity(Activity activity) {
        var lesson = activity.getLesson();
        var topic = lesson.getTopic();
        var pgs = topic.getProgramGradeSubject();
        return new HierarchyResult(
                pgs.getSubject().getId(),
                topic.getId(),
                null
        );
    }

    private static HierarchyResult doResolveExercise(Exercise exercise) {
        Long topicId = exercise.getTopicId();
        if (topicId == null) {
            return new HierarchyResult(null, null, null);
        }
        return new HierarchyResult(null, topicId, null);
    }

    public record HierarchyResult(Long subjectId, Long topicId, Long chapterId) {
    }
}
