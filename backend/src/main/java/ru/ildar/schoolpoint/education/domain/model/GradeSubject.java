package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "grade_subject", uniqueConstraints = {
    @UniqueConstraint(name = "uk_grade_subject_program_code", columnNames = {"program_id", "code"}),
    @UniqueConstraint(name = "uk_grade_subject_subject_grade", columnNames = {"subject_id", "grade_id"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class GradeSubject extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "program_id")
    private Program program;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subject_id", nullable = false)
    private SubjectEntity subject;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "grade_id", nullable = false)
    private GradeLevelEntity grade;

    @Column(name = "code", nullable = false, length = 50)
    private String code;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(name = "current_version", nullable = false)
    private Integer currentVersion = 0;

    @Column(name = "published_version")
    private Integer publishedVersion;

    @Column(name = "snapshot_id")
    private UUID snapshotId;

    @OneToMany(mappedBy = "gradeSubject", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("sortOrder ASC")
    private List<Curriculum> curricula = new ArrayList<>();

    public GradeSubject(Program program, SubjectEntity subject, GradeLevelEntity grade,
                       String code, String title, String description, Integer sortOrder, Long createdBy) {
        this.program = program;
        this.subject = subject;
        this.grade = grade;
        this.code = code;
        this.title = title;
        this.description = description;
        this.sortOrder = sortOrder;
        this.currentVersion = 0;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String title, String description, Integer sortOrder, Long updatedBy) {
        this.title = title;
        this.description = description;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }

    public void changeProgram(Program program, Long userId) {
        this.program = program;
        this.updatedBy = userId;
    }

    public void incrementVersion() {
        this.currentVersion++;
    }

    public void publish(Integer version, UUID snapshotId, Long publishedBy) {
        this.publishedVersion = version;
        this.snapshotId = snapshotId;
        this.updatedBy = publishedBy;
    }

    public void unpublish(Long userId) {
        this.publishedVersion = null;
        this.snapshotId = null;
        this.updatedBy = userId;
    }

    public Curriculum addCurriculum(String gradeLevel, String title, Integer hours, Integer sortOrder, Long userId) {
        Curriculum curriculum = new Curriculum(this, gradeLevel, title, hours, sortOrder, userId);
        this.curricula.add(curriculum);
        return curriculum;
    }

    public void removeCurriculum(Curriculum curriculum) {
        this.curricula.remove(curriculum);
    }
}
