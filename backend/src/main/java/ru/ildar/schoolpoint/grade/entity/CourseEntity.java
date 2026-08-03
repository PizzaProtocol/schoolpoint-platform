package ru.ildar.schoolpoint.grade.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.ManyToOne;
import lombok.Getter;
import lombok.Setter;
import ru.ildar.schoolpoint.audit.annotation.AuditableEntity;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;

@Entity
@Getter
@Setter
@Table(name = "course")
public class CourseEntity implements AuditableEntity {
    @Id
    private Long id;

    @Column(name = "is_active")
    private boolean active = true;

    @ManyToOne
    private UserEntity teacher;

    @ManyToOne
    private SubjectEntity subject;

    @ManyToOne
    private GradeScaleEntity scale;

    @Override
    public AuditEventType auditCreateEvent() { return AuditEventType.SYSTEM_SETTING_UPDATED; }

    @Override
    public AuditEventType auditUpdateEvent() { return AuditEventType.SYSTEM_SETTING_UPDATED; }

    @Override
    public AuditEventType auditDeleteEvent() { return AuditEventType.SYSTEM_SETTING_UPDATED; }

    @Override
    public String auditResourceType() { return "COURSE"; }

    @Override
    public String auditResourceId() { return id != null ? id.toString() : null; }

    @Override
    public String auditResourceName() { return "Course " + id; }
}
