package ru.ildar.schoolpoint.assessment.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;

@Component
@RequiredArgsConstructor
public class QuestionHierarchyResolver {

    private final EducationActivityRepository activityRepository;

    public HierarchyResult resolve(Long activityId) {
        Activity activity = activityRepository.findById(activityId)
                .orElseThrow(() -> new BusinessException("Activity not found"));
        return doResolve(activity);
    }

    public HierarchyResult resolve(Activity activity) {
        return doResolve(activity);
    }

    public HierarchyResult resolve(QuestionEntity question) {
        if (question.getActivity() != null) {
            return doResolve(question.getActivity());
        }
        return null;
    }

    private static HierarchyResult doResolve(Activity activity) {
        var lesson = activity.getLesson();
        var topic = lesson.getTopic();
        var pgs = topic.getCurriculum().getProgramGradeSubject();
        return new HierarchyResult(
                pgs.getSubject().getId(),
                topic.getId(),
                null
        );
    }

    public record HierarchyResult(Long subjectId, Long topicId, Long chapterId) {
    }
}
