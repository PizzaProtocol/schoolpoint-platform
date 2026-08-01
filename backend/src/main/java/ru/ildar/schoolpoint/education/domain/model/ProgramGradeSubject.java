package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

@Entity
@Table(name = "program_grade_subject")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ProgramGradeSubject extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "program_grade_id", nullable = false)
    private ProgramGrade programGrade;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "subject_id", nullable = false)
    private SubjectEntity subject;

    public ProgramGradeSubject(ProgramGrade programGrade, SubjectEntity subject, Long createdBy) {
        this.programGrade = programGrade;
        this.subject = subject;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }
}
