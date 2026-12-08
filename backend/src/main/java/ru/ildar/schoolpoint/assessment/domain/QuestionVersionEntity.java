package ru.ildar.schoolpoint.assessment.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

@Entity
@Table(name = "question_version")
@EntityListeners(AuditingEntityListener.class)
public class QuestionVersionEntity {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "question_id", nullable = false)
    private QuestionEntity question;

    @Column(name = "version_number", nullable = false)
    private int versionNumber;

    @Column(nullable = false)
    private String title;

    @Column(name = "question_text", nullable = false, columnDefinition = "TEXT")
    private String questionText;

    @Column(columnDefinition = "TEXT")
    private String explanation;

    @Enumerated(EnumType.STRING)
    @Column(name = "question_type", nullable = false, length = 30)
    private QuestionType questionType;

    @Column(name = "subject_id")
    private Long subjectId;

    @Column(name = "topic_id")
    private Long topicId;

    @Column(name = "chapter_id")
    private Long chapterId;

    @Column(name = "difficulty_level", nullable = false)
    private int difficultyLevel;

    @Column(nullable = false)
    private int points = 10;

    @Column(name = "xp_reward")
    private Integer xpReward;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private QuestionStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "content_scope", nullable = false, length = 10)
    private ContentScope contentScope;

    /**
     * Структурированный контент вопросов со сложной моделью данных (JSONB).
     *
     * <p>Используется типами:
     * <ul>
     *   <li>{@link QuestionType#INPUT} / {@link QuestionType#FILL_GAPS} (InputQuestionContent)</li>
     *   <li>{@link QuestionType#SENTENCE_BUILDER} (SentenceBuilderContent)</li>
     * </ul>
     * Для остальных типов поле должно быть null.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "content_json")
    private String contentJson;

    @Enumerated(EnumType.STRING)
    @Column(name = "answer_feedback_mode", nullable = false, length = 30)
    private AnswerFeedbackMode answerFeedbackMode = AnswerFeedbackMode.IMMEDIATE;

    @ManyToMany
    @JoinTable(
            name = "question_version_tag",
            joinColumns = @JoinColumn(name = "question_version_id"),
            inverseJoinColumns = @JoinColumn(name = "tag_id")
    )
    private Set<TagEntity> tags = new HashSet<>();

    @OneToMany(mappedBy = "questionVersion", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position ASC")
    private List<TaskEntity> tasks = new ArrayList<>();

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected QuestionVersionEntity() {
    }

    public QuestionVersionEntity(QuestionEntity question, int versionNumber, String title, String questionText,
                                  String explanation, QuestionType questionType, int difficultyLevel,
                                  int points, Integer xpReward,
                                  Long subjectId, Long topicId, Long chapterId,
                                  QuestionStatus status, ContentScope contentScope) {
        this(question, versionNumber, title, questionText, explanation, questionType, difficultyLevel,
                points, xpReward, subjectId, topicId, chapterId, status, contentScope, AnswerFeedbackMode.IMMEDIATE);
    }

    public QuestionVersionEntity(QuestionEntity question, int versionNumber, String title, String questionText,
                                  String explanation, QuestionType questionType, int difficultyLevel,
                                  int points, Integer xpReward,
                                  Long subjectId, Long topicId, Long chapterId,
                                  QuestionStatus status, ContentScope contentScope,
                                  AnswerFeedbackMode answerFeedbackMode) {
        Objects.requireNonNull(question, "question must not be null");
        Objects.requireNonNull(questionType, "questionType must not be null");
        Objects.requireNonNull(status, "status must not be null");
        Objects.requireNonNull(contentScope, "contentScope must not be null");

        if (versionNumber <= 0) {
            throw new IllegalArgumentException("versionNumber must be greater than 0, but was: " + versionNumber);
        }
        validateFields(title, questionText, questionType, difficultyLevel, points);

        this.id = UUID.randomUUID();
        this.question = question;
        this.versionNumber = versionNumber;
        this.title = title;
        this.questionText = questionText;
        this.explanation = explanation;
        this.questionType = questionType;
        this.difficultyLevel = difficultyLevel;
        this.points = points;
        this.xpReward = xpReward;
        this.subjectId = subjectId;
        this.topicId = topicId;
        this.chapterId = chapterId;
        this.status = status;
        this.contentScope = contentScope;
        this.answerFeedbackMode = answerFeedbackMode != null ? answerFeedbackMode : AnswerFeedbackMode.IMMEDIATE;
    }

    public QuestionVersionEntity copyAsDraft(QuestionEntity newQuestion, int versionNumber) {
        QuestionVersionEntity draft = new QuestionVersionEntity(
                newQuestion, versionNumber,
                this.title, this.questionText, this.explanation, this.questionType,
                this.difficultyLevel, this.points, this.xpReward,
                this.subjectId, this.topicId, this.chapterId,
                QuestionStatus.DRAFT, this.contentScope, this.answerFeedbackMode);

        draft.contentJson = this.contentJson;
        draft.copyTasksFrom(this);
        draft.copyTagsFrom(this);

        return draft;
    }

    private void copyTasksFrom(QuestionVersionEntity source) {
        for (TaskEntity sourceTask : source.tasks) {
            TaskEntity copiedTask = new TaskEntity(this, sourceTask);
            copiedTask.copyOptionsFrom(sourceTask);
            this.tasks.add(copiedTask);
        }
    }

    private void copyTagsFrom(QuestionVersionEntity source) {
        this.tags.addAll(source.tags);
    }

    private static void validateFields(String title, String questionText, QuestionType questionType,
                                       int difficultyLevel, int points) {
        Objects.requireNonNull(questionType, "questionType must not be null");
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("title must not be blank");
        }
        if (questionText == null || questionText.isBlank()) {
            throw new IllegalArgumentException("questionText must not be blank");
        }
        if (questionType == QuestionType.MATCHING) {
            throw new IllegalArgumentException("MATCHING questions are not supported yet");
        }
        if (questionType == QuestionType.ORDERING) {
            throw new IllegalArgumentException("ORDERING questions are not supported yet");
        }
        if (difficultyLevel < 1 || difficultyLevel > 5) {
            throw new IllegalArgumentException("difficultyLevel must be between 1 and 5, but was: " + difficultyLevel);
        }
        if (points <= 0) {
            throw new IllegalArgumentException("points must be positive, but was: " + points);
        }
    }

    private void requireDraft() {
        if (status != QuestionStatus.DRAFT) {
            throw new IllegalStateException(
                    "Operation requires DRAFT status, but current status is " + status);
        }
    }

    /**
     * Legacy compatibility adapter. New code should use {@link TaskEntity#addOption}.
     * The option is created through the primary Task, so Task remains the owner.
     */
    public QuestionOptionEntity addOption(String text, boolean isCorrect, int orderNumber) {
        requireDraft();
        TaskEntity task = primaryTask().orElseGet(this::createPrimaryTask);
        if (task.getTaskType() != questionType) {
            task.syncTaskType(questionType);
        }
        return task.addOption(text, isCorrect, orderNumber);
    }

    private TaskEntity createPrimaryTask() {
        TaskEntity task = new TaskEntity(
                this, 1, questionType, questionText, contentJson, explanation, null);
        tasks.add(task);
        return task;
    }

    public void applyUpdate(String title, String questionText, String explanation,
                             QuestionType questionType, int difficultyLevel, int points,
                             Integer xpReward, Long subjectId, Long topicId,
                             ContentScope contentScope) {
        applyUpdate(title, questionText, explanation, questionType, difficultyLevel, points,
                xpReward, subjectId, topicId, contentScope, null);
    }

    public void applyUpdate(String title, String questionText, String explanation,
                             QuestionType questionType, int difficultyLevel, int points,
                             Integer xpReward, Long subjectId, Long topicId,
                             ContentScope contentScope, AnswerFeedbackMode answerFeedbackMode) {
        requireDraft();
        Objects.requireNonNull(contentScope, "contentScope must not be null");
        validateFields(title, questionText, questionType, difficultyLevel, points);

        this.title = title;
        this.questionText = questionText;
        this.explanation = explanation;
        this.questionType = questionType;
        this.difficultyLevel = difficultyLevel;
        this.points = points;
        this.xpReward = xpReward;
        this.subjectId = subjectId;
        this.topicId = topicId;
        this.contentScope = contentScope;
        if (answerFeedbackMode != null) {
            this.answerFeedbackMode = answerFeedbackMode;
        }
    }

    public void replaceTags(Set<TagEntity> newTags) {
        requireDraft();
        tags.clear();
        if (newTags != null) {
            tags.addAll(newTags);
        }
    }

    /**
     * Устанавливает сериализованный JSON-контент вопроса (для INPUT, FILL_GAPS, SENTENCE_BUILDER).
     * Валидация структуры JSON выполняется на уровне Application Service до вызова этого метода.
     *
     * @param contentJson сериализованный JSON контента
     * @throws IllegalStateException если статус версии отличен от DRAFT
     */
    public void applyContentJson(String contentJson) {
        requireDraft();
        this.contentJson = contentJson;
    }

    /**
     * Очищает структурированный JSON-контент вопроса (например, при смене типа вопроса на обычный).
     *
     * @throws IllegalStateException если статус версии отличен от DRAFT
     */
    public void clearContentJson() {
        requireDraft();
        this.contentJson = null;
    }

    /**
     * Updates hierarchy fields from the Exercise ownership.
     *
     * <p>subjectId is no longer resolved from Exercise directly (Exercise has topicId only).
     * topicId is set from Exercise.topicId.
     * chapterId is always null (removed legacy field).
     */
    public void updateHierarchyFromExercise(Long subjectId, Long topicId) {
        this.subjectId = subjectId;
        this.topicId = topicId;
        this.chapterId = null;
    }

    public void clearOptions() {
        requireDraft();
        tasks.forEach(TaskEntity::clearOptions);
    }

    public void publish() {
        if (status != QuestionStatus.IN_REVIEW && status != QuestionStatus.DRAFT) {
            throw new IllegalStateException(
                    "Cannot publish: current status is " + status + ", expected DRAFT or IN_REVIEW");
        }
        validateBeforePublish();
        this.status = QuestionStatus.PUBLISHED;
    }

    public void archive() {
        if (status != QuestionStatus.PUBLISHED) {
            throw new IllegalStateException(
                    "Cannot archive: current status is " + status + ", expected PUBLISHED");
        }
        this.status = QuestionStatus.ARCHIVED;
    }

    private void validateBeforePublish() {
        switch (questionType) {
            case SINGLE_CHOICE -> validateSingleChoice();
            case MULTIPLE_CHOICE -> validateMultipleChoice();
            case TRUE_FALSE -> validateTrueFalse();
            case SHORT_TEXT -> { }
            case NUMBER -> { }
            case INPUT -> validateInputContent();
            case MATCHING ->
                throw new IllegalStateException("MATCHING questions are not supported yet");
            case ORDERING ->
                throw new IllegalStateException("ORDERING questions are not supported yet");
            case EXPRESSION -> { }
            case FILL_IN_BLANKS -> { }
            case FILL_GAPS -> validateInputContent();
            case INTERACTIVE_PDF, INTERACTIVE_IMAGE -> { }
            case SENTENCE_BUILDER -> validateSentenceBuilderContent();
        }
    }

    private void validateInputContent() {
        if (contentJson == null || contentJson.isBlank()) {
            throw new IllegalStateException(
                    "INPUT question must have content_json before publishing");
        }
        if (!getOptions().isEmpty()) {
            throw new IllegalStateException(
                    "INPUT question must not have options");
        }
    }

    private void validateSentenceBuilderContent() {
        if (contentJson == null || contentJson.isBlank()) {
            throw new IllegalStateException(
                    "SENTENCE_BUILDER question must have content_json before publishing");
        }
        if (!getOptions().isEmpty()) {
            throw new IllegalStateException(
                    "SENTENCE_BUILDER question must not have options");
        }
    }

    private void validateSingleChoice() {
        List<QuestionOptionEntity> currentOptions = getOptions();
        if (currentOptions.size() < 2) {
            throw new IllegalStateException(
                    "SINGLE_CHOICE question must have at least 2 options, but has " + currentOptions.size());
        }
        long correctCount = currentOptions.stream().filter(QuestionOptionEntity::isCorrect).count();
        if (correctCount != 1) {
            throw new IllegalStateException(
                    "SINGLE_CHOICE question must have exactly 1 correct answer, but has " + correctCount);
        }
    }

    private void validateMultipleChoice() {
        List<QuestionOptionEntity> currentOptions = getOptions();
        if (currentOptions.size() < 2) {
            throw new IllegalStateException(
                    "MULTIPLE_CHOICE question must have at least 2 options, but has " + currentOptions.size());
        }
        long correctCount = currentOptions.stream().filter(QuestionOptionEntity::isCorrect).count();
        if (correctCount < 1) {
            throw new IllegalStateException(
                    "MULTIPLE_CHOICE question must have at least 1 correct answer, but has " + correctCount);
        }
    }

    private void validateTrueFalse() {
        List<QuestionOptionEntity> currentOptions = getOptions();
        if (currentOptions.size() != 2) {
            throw new IllegalStateException(
                    "TRUE_FALSE question must have exactly 2 options, but has " + currentOptions.size());
        }
        long correctCount = currentOptions.stream().filter(QuestionOptionEntity::isCorrect).count();
        if (correctCount != 1) {
            throw new IllegalStateException(
                    "TRUE_FALSE question must have exactly 1 correct answer, but has " + correctCount);
        }
    }

    public UUID getId() {
        return id;
    }

    public QuestionEntity getQuestion() {
        return question;
    }

    public int getVersionNumber() {
        return versionNumber;
    }

    public String getTitle() {
        return title;
    }

    public String getQuestionText() {
        return questionText;
    }

    public String getExplanation() {
        return explanation;
    }

    public QuestionType getQuestionType() {
        return questionType;
    }

    public int getDifficultyLevel() {
        return difficultyLevel;
    }

    public int getPoints() {
        return points;
    }

    public Integer getXpReward() {
        return xpReward;
    }

    public Long getSubjectId() {
        return subjectId;
    }

    public Long getTopicId() {
        return topicId;
    }

    public Long getChapterId() {
        return chapterId;
    }

    public QuestionStatus getStatus() {
        return status;
    }

    public ContentScope getContentScope() {
        return contentScope;
    }

    public AnswerFeedbackMode getAnswerFeedbackMode() {
        return answerFeedbackMode;
    }

    public String getContentJson() {
        return contentJson;
    }

    public Set<TagEntity> getTags() {
        return Collections.unmodifiableSet(tags);
    }

    /**
     * Legacy compatibility view. Options are owned by Tasks; this aggregates them
     * in Task order and option order for existing API mappers/snapshot readers.
     */
    public List<QuestionOptionEntity> getOptions() {
        return tasks.stream()
                .flatMap(task -> task.getOptions().stream())
                .toList();
    }

    public List<TaskEntity> getTasks() {
        return Collections.unmodifiableList(tasks);
    }

    /** Primary Task is position 1 in the current 1:1 legacy-compatible model. */
    public Optional<TaskEntity> primaryTask() {
        return tasks.stream()
                .filter(task -> task.getPosition() == 1)
                .findFirst();
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Long getVersion() {
        return version;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof QuestionVersionEntity that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
