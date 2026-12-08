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
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

@Entity
@Table(name = "task")
@EntityListeners(AuditingEntityListener.class)
public class TaskEntity {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "question_version_id", nullable = false)
    private QuestionVersionEntity questionVersion;

    @Column(name = "position", nullable = false)
    private int position;

    @Enumerated(EnumType.STRING)
    @Column(name = "task_type", nullable = false, length = 30)
    private QuestionType taskType;

    @Column(name = "content", nullable = false, columnDefinition = "TEXT")
    private String content;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "content_json")
    private String contentJson;

    @Column(name = "general_explanation", columnDefinition = "TEXT")
    private String generalExplanation;

    @Column(name = "step_by_step_solution", columnDefinition = "TEXT")
    private String stepByStepSolution;

    @OneToMany(mappedBy = "task", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("orderNumber ASC")
    private List<QuestionOptionEntity> options = new ArrayList<>();

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected TaskEntity() {
        // For JPA
    }

    TaskEntity(
            QuestionVersionEntity questionVersion,
            int position,
            QuestionType taskType,
            String content,
            String contentJson,
            String generalExplanation,
            String stepByStepSolution) {

        this.questionVersion = Objects.requireNonNull(
                questionVersion,
                "questionVersion must not be null"
        );

        this.taskType = Objects.requireNonNull(
                taskType,
                "taskType must not be null"
        );

        validatePosition(position);
        validateContent(content);

        this.id = UUID.randomUUID();
        this.position = position;
        this.content = content;
        this.contentJson = contentJson;
        this.generalExplanation = generalExplanation;
        this.stepByStepSolution = stepByStepSolution;
    }

    /**
     * Constructor for creating an independent copy of another Task.
     *
     * The new Task receives a new UUID and belongs exclusively
     * to the target QuestionVersion.
     */
    TaskEntity(QuestionVersionEntity questionVersion, TaskEntity source) {

        this.questionVersion = Objects.requireNonNull(
                questionVersion,
                "questionVersion must not be null"
        );

        Objects.requireNonNull(source, "source must not be null");

        this.id = UUID.randomUUID();
        this.position = source.position;
        this.taskType = source.taskType;
        this.content = source.content;
        this.contentJson = source.contentJson;
        this.generalExplanation = source.generalExplanation;
        this.stepByStepSolution = source.stepByStepSolution;
    }

    public UUID getId() {
        return id;
    }

    public int getPosition() {
        return position;
    }

    public QuestionType getTaskType() {
        return taskType;
    }

    public String getContent() {
        return content;
    }

    public String getContentJson() {
        return contentJson;
    }

    public String getGeneralExplanation() {
        return generalExplanation;
    }

    public String getStepByStepSolution() {
        return stepByStepSolution;
    }

    public Long getVersion() {
        return version;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public QuestionVersionEntity getQuestionVersion() {
        return questionVersion;
    }

    public List<QuestionOptionEntity> getOptions() {
        return Collections.unmodifiableList(options);
    }

    // ---------------------------------------------------------------------
    // Synchronization methods for QuestionVersionEntity
    // ---------------------------------------------------------------------

    void syncTaskType(QuestionType newTaskType) {
        requireDraft();
        Objects.requireNonNull(newTaskType, "taskType must not be null");

        // Case A: Task has options, but new type does not support options.
        // Reject the change to avoid silently leaving incompatible data.
        if (!options.isEmpty() && !supportsOptions(newTaskType)) {
            throw new IllegalStateException(
                    "Cannot change taskType to " + newTaskType
                            + " because this Task has " + options.size() + " option(s). "
                            + "Options must be cleared first (e.g., via clearOptions())."
            );
        }

        // Case B: Task has contentJson, but new type does not support contentJson.
        // Reject the change; caller must explicitly clear contentJson first.
        if (contentJson != null && !supportsContentJson(newTaskType)) {
            throw new IllegalStateException(
                    "Cannot change taskType to " + newTaskType
                            + " because this Task has contentJson. "
                            + "contentJson must be cleared first (e.g., via syncContentJson(null))."
            );
        }

        // Case C: New type requires contentJson, but Task is in DRAFT and contentJson is null.
        // Allow the change — DRAFT may be incomplete. Completeness is validated at publish time.
        // Case D: New type supports options — keep existing options (if any).
        // No automatic deletion; caller decides explicitly.

        this.taskType = newTaskType;
    }

    /**
     * Returns true if the given QuestionType supports contentJson.
     */
    public static boolean supportsContentJson(QuestionType taskType) {
        return switch (taskType) {
            case INPUT, FILL_GAPS, FILL_IN_BLANKS, SENTENCE_BUILDER -> true;
            case SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE,
                 SHORT_TEXT, NUMBER, EXPRESSION,
                 INTERACTIVE_PDF, INTERACTIVE_IMAGE,
                 MATCHING, ORDERING -> false;
        };
    }

    void syncContent(String content) {
        requireDraft();
        validateContent(content);
        this.content = content;
    }

    void syncGeneralExplanation(String generalExplanation) {
        requireDraft();
        this.generalExplanation = generalExplanation;
    }

    public void syncContentJson(String contentJson) {
        requireDraft();
        this.contentJson = contentJson;
    }

    // ---------------------------------------------------------------------
    // Option management
    // ---------------------------------------------------------------------

    public QuestionOptionEntity addOption(
            String text,
            boolean isCorrect,
            int orderNumber) {

        requireDraft();
        validateOrderNumber(orderNumber);
        validateTaskTypeSupportsOptions();

        boolean orderExists = options.stream()
                .anyMatch(option ->
                        option.getOrderNumber() == orderNumber
                );

        if (orderExists) {
            throw new IllegalArgumentException(
                    "Option with orderNumber "
                            + orderNumber
                            + " already exists in this task"
            );
        }

        QuestionOptionEntity option = new QuestionOptionEntity(
                this,
                text,
                isCorrect,
                orderNumber
        );

        options.add(option);
        return option;
    }

    /**
     * Checks whether the current taskType supports answer options.
     * Throws if options are not allowed for this task type.
     */
    private void validateTaskTypeSupportsOptions() {
        if (!supportsOptions(taskType)) {
            throw new IllegalStateException(
                    "Task type " + taskType + " does not support answer options"
            );
        }
    }

    /**
     * Returns true if the given QuestionType supports answer options.
     * This is the single source of truth for option support within the domain.
     */
    static boolean supportsOptions(QuestionType taskType) {
        return switch (taskType) {
            case SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE,
                 SHORT_TEXT, NUMBER, EXPRESSION -> true;
            case INPUT, FILL_GAPS, FILL_IN_BLANKS,
                 SENTENCE_BUILDER, INTERACTIVE_PDF, INTERACTIVE_IMAGE,
                 MATCHING, ORDERING -> false;
        };
    }

    /**
     * Changes the order number of an existing Option.
     *
     * All collection access and uniqueness validation are owned by Task.
     * The Option cannot independently inspect or modify Task's collection.
     */
    void changeOptionOrderNumber(
            QuestionOptionEntity option,
            int newOrderNumber) {

        validateOptionOrderNumberChange(option, newOrderNumber);
        option.assignOrderNumberFromTask(this, newOrderNumber);
    }

    /**
     * Validates that an Option's order number can be changed.
     *
     * This method centralizes all validation logic for order number changes.
     * It must be called by Task.changeOptionOrderNumber() and
     * QuestionOptionEntity.assignOrderNumberFromTask() to ensure
     * the uniqueness invariant cannot be bypassed.
     */
    void validateOptionOrderNumberChange(
            QuestionOptionEntity option,
            int newOrderNumber) {

        requireDraft();
        Objects.requireNonNull(option, "option must not be null");
        validateOrderNumber(newOrderNumber);

        if (option.getTask() != this) {
            throw new IllegalArgumentException(
                    "Option does not belong to this Task"
            );
        }

        boolean belongsToTask = options.stream()
                .anyMatch(existing -> existing == option);

        if (!belongsToTask) {
            throw new IllegalArgumentException(
                    "Option is not present in this Task collection"
            );
        }

        boolean orderExists = options.stream()
                .anyMatch(existing ->
                        existing != option
                                && existing.getOrderNumber() == newOrderNumber
                );

        if (orderExists) {
            throw new IllegalArgumentException(
                    "Option with orderNumber "
                            + newOrderNumber
                            + " already exists in this task"
            );
        }
    }

    public void clearOptions() {
        requireDraft();
        options.clear();
    }

    /**
     * Completely replaces target Task options with independent copies
     * of source Task options.
     *
     * Source may belong to a published QuestionVersion.
     * Target must belong to a DRAFT QuestionVersion.
     */
    void copyOptionsFrom(TaskEntity source) {

        if (source == null) {
            throw new IllegalArgumentException(
                    "source task must not be null"
            );
        }

        if (source == this) {
            throw new IllegalArgumentException(
                    "cannot copy options from task to itself"
            );
        }

        requireDraft();

        options.clear();

        for (QuestionOptionEntity sourceOption : source.options) {

            QuestionOptionEntity copiedOption = new QuestionOptionEntity(
                    this,
                    sourceOption.getText(),
                    sourceOption.isCorrect(),
                    sourceOption.getOrderNumber()
            );

            options.add(copiedOption);
        }
    }

    // ---------------------------------------------------------------------
    // Validation
    // ---------------------------------------------------------------------

    private void requireDraft() {

        if (questionVersion == null) {
            throw new IllegalStateException(
                    "Task must belong to a QuestionVersion"
            );
        }

        QuestionStatus status = questionVersion.getStatus();

        if (status != QuestionStatus.DRAFT) {
            throw new IllegalStateException(
                    "Task modification requires DRAFT QuestionVersion, "
                            + "but current status is "
                            + status
            );
        }
    }

    private static void validatePosition(int position) {

        if (position <= 0) {
            throw new IllegalArgumentException(
                    "position must be greater than 0, but was: "
                            + position
            );
        }
    }

    private static void validateContent(String content) {

        if (content == null || content.isBlank()) {
            throw new IllegalArgumentException(
                    "content must not be blank"
            );
        }
    }

    static void validateOrderNumber(int orderNumber) {

        if (orderNumber <= 0) {
            throw new IllegalArgumentException(
                    "orderNumber must be greater than 0, but was: "
                            + orderNumber
            );
        }
    }

    // ---------------------------------------------------------------------
    // Equality
    // ---------------------------------------------------------------------

    @Override
    public boolean equals(Object o) {

        if (this == o) {
            return true;
        }

        if (!(o instanceof TaskEntity that)) {
            return false;
        }

        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}