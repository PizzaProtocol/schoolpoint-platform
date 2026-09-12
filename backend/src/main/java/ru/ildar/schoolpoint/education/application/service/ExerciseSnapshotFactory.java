package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionOptionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.education.domain.model.*;
import ru.ildar.schoolpoint.education.infrastructure.repository.*;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

/**
 * Builds {@link ExerciseSnapshotV1} from an {@link Exercise} entity.
 *
 * <p>All dictionary data (subject name, topic names) is denormalized into the snapshot
 * so that future renames/deletes in the Library have zero effect on existing Activity renders.
 *
 * <p>Questions must be loaded eagerly before calling {@link #buildSnapshot}. The factory
 * expects the Exercise to have its questions collection initialized (via
 * {@code EntityGraph} or explicit fetch).
 */
@Component
@RequiredArgsConstructor
public class ExerciseSnapshotFactory {

    private final SubjectRepository subjectRepository;
    private final EducationTopicRepository educationTopicRepository;
    private final ExerciseTopicRepository exerciseTopicRepository;
    private final ExerciseGradeRepository exerciseGradeRepository;
    private final ExerciseTagRepository exerciseTagRepository;
    private final ObjectMapper objectMapper;

    /**
     * Builds a complete, immutable snapshot of the given Exercise.
     *
     * @param exercise the exercise to snapshot (must have questions loaded)
     * @return the snapshot record, ready for JSON serialization
     * @throws IllegalStateException if required dictionary data cannot be resolved
     */
    public ExerciseSnapshotV1 buildSnapshot(Exercise exercise) {
        // ── Denormalize subject ────────────────────────────────────────────
        ExerciseSnapshotV1.SubjectSnapshot subjectSnapshot = resolveSubject(exercise.getSubjectId());

        // ── Denormalize topics ─────────────────────────────────────────────
        List<ExerciseSnapshotV1.TopicSnapshot> topicSnapshots = resolveTopics(exercise.getId());

        // ── Grade IDs ──────────────────────────────────────────────────────
        List<Long> gradeIds = exerciseGradeRepository.findGradeIdsByExerciseId(exercise.getId());

        // ── Tag IDs ────────────────────────────────────────────────────────
        List<UUID> tagIds = exerciseTagRepository.findTagIdsByExerciseId(exercise.getId());

        // ── Questions (frozen at snapshot time) ────────────────────────────
        List<ExerciseSnapshotV1.QuestionSnapshot> questionSnapshots = snapshotQuestions(exercise.getQuestions());

        // ── Pre-computed stats ─────────────────────────────────────────────
        ExerciseSnapshotV1.StatsSnapshot stats = computeStats(questionSnapshots);

        return new ExerciseSnapshotV1(
                ExerciseSnapshotV1.CURRENT_VERSION,
                exercise.getId(),
                exercise.getCode(),
                exercise.getTitle(),
                exercise.getDescription(),
                exercise.getExerciseType() != null ? exercise.getExerciseType().name() : null,
                exercise.getStatus() != null ? exercise.getStatus().name() : null,
                exercise.getBasePoints(),
                exercise.getEstimatedTimeMinutes(),
                exercise.getPurpose(),
                exercise.getLanguage(),
                exercise.getVisibilityScope() != null ? exercise.getVisibilityScope().name() : null,
                subjectSnapshot,
                topicSnapshots,
                gradeIds,
                tagIds,
                questionSnapshots,
                stats
        );
    }

    /**
     * Serializes the snapshot to a JSON string suitable for JSONB storage.
     */
    public String serialize(ExerciseSnapshotV1 snapshot) {
        try {
            return objectMapper.writeValueAsString(snapshot);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize exercise snapshot", e);
        }
    }

    // ── Private helpers ─────────────────────────────────────────────────────

    private ExerciseSnapshotV1.SubjectSnapshot resolveSubject(Long subjectId) {
        if (subjectId == null) {
            return null;
        }
        return subjectRepository.findById(subjectId)
                .map(s -> new ExerciseSnapshotV1.SubjectSnapshot(s.getId(), s.getName()))
                .orElse(null);
    }

    private List<ExerciseSnapshotV1.TopicSnapshot> resolveTopics(Long exerciseId) {
        List<Long> topicIds = exerciseTopicRepository.findTopicIdsByExerciseId(exerciseId);
        if (topicIds.isEmpty()) {
            return Collections.emptyList();
        }
        List<Topic> topics = educationTopicRepository.findAllById(topicIds);
        return topics.stream()
                .map(t -> new ExerciseSnapshotV1.TopicSnapshot(t.getId(), t.getTitle()))
                .toList();
    }

    private List<ExerciseSnapshotV1.QuestionSnapshot> snapshotQuestions(List<QuestionEntity> questions) {
        if (questions == null || questions.isEmpty()) {
            return Collections.emptyList();
        }
        List<ExerciseSnapshotV1.QuestionSnapshot> snapshots = new ArrayList<>();
        for (QuestionEntity question : questions) {
            QuestionVersionEntity version = question.getPublishedVersion()
                    .or(() -> question.getCurrentVersion())
                    .orElse(null);
            if (version == null) {
                continue;
            }
            snapshots.add(snapshotQuestion(question, version));
        }
        return snapshots;
    }

    private ExerciseSnapshotV1.QuestionSnapshot snapshotQuestion(QuestionEntity question,
                                                                  QuestionVersionEntity version) {
        List<ExerciseSnapshotV1.OptionSnapshot> optionSnapshots = version.getOptions().stream()
                .map(this::snapshotOption)
                .toList();

        return new ExerciseSnapshotV1.QuestionSnapshot(
                question.getId(),
                version.getTitle(),
                version.getQuestionText(),
                version.getExplanation(),
                version.getQuestionType() != null ? version.getQuestionType().name() : null,
                version.getDifficultyLevel(),
                version.getPoints(),
                optionSnapshots,
                version.getContentJson()
        );
    }

    private ExerciseSnapshotV1.OptionSnapshot snapshotOption(QuestionOptionEntity option) {
        return new ExerciseSnapshotV1.OptionSnapshot(
                option.getId(),
                option.getText(),
                option.isCorrect(),
                option.getOrderNumber()
        );
    }

    private ExerciseSnapshotV1.StatsSnapshot computeStats(List<ExerciseSnapshotV1.QuestionSnapshot> questions) {
        if (questions.isEmpty()) {
            return new ExerciseSnapshotV1.StatsSnapshot(0, 0, null);
        }
        long totalPoints = questions.stream()
                .mapToLong(q -> q.points() != null ? q.points() : 0)
                .sum();
        double avgDifficulty = questions.stream()
                .filter(q -> q.difficultyLevel() != null)
                .mapToInt(ExerciseSnapshotV1.QuestionSnapshot::difficultyLevel)
                .average()
                .orElse(0.0);
        return new ExerciseSnapshotV1.StatsSnapshot(
                questions.size(),
                totalPoints,
                Math.round(avgDifficulty * 10.0) / 10.0
        );
    }
}
