package ru.ildar.schoolpoint.assessment.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Test factory for creating TaskEntity instances.
 * Package-private access to TaskEntity constructor.
 */
public class TaskEntityTestFactory {

    public static TaskEntity createTask(
            QuestionVersionEntity questionVersion,
            int position,
            QuestionType taskType,
            String content,
            String contentJson,
            String generalExplanation,
            String stepByStepSolution) {
        return new TaskEntity(questionVersion, position, taskType, content, contentJson, generalExplanation, stepByStepSolution);
    }

    public static void setId(TaskEntity task, UUID id) {
        try {
            var field = TaskEntity.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(task, id);
        } catch (Exception e) {
            throw new RuntimeException("Failed to set ID", e);
        }
    }

    public static void setOptions(TaskEntity task, List<QuestionOptionEntity> options) {
        try {
            var field = TaskEntity.class.getDeclaredField("options");
            field.setAccessible(true);
            field.set(task, new ArrayList<>(options));
        } catch (Exception e) {
            throw new RuntimeException("Failed to set options", e);
        }
    }

    public static QuestionOptionEntity createOption(TaskEntity task, String text, boolean isCorrect, int orderNumber) {
        return new QuestionOptionEntity(task, text, isCorrect, orderNumber);
    }
}