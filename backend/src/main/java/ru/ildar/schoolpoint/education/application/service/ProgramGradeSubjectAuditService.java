package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;

import static ru.ildar.schoolpoint.audit.model.AuditEventType.CURRICULUM_GRADE_SUBJECT_CREATED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.CURRICULUM_GRADE_SUBJECT_CREATE_FAILED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.CURRICULUM_GRADE_SUBJECT_DELETED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.CURRICULUM_GRADE_SUBJECT_UPDATE_FAILED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.CURRICULUM_GRADE_SUBJECT_UPDATED;

/**
 * Аудит операций над {@link ProgramGradeSubject}.
 * <p>
 * Единственное место, которое знает внутреннее устройство Audit DSL:
 * {@link ContentDetails}, {@link AuditDetails}, {@link ContentDetails.FieldChange}.
 * Командные сервисы вызывают простые методы {@code record*(...)}.
 */
@Service
@RequiredArgsConstructor
public class ProgramGradeSubjectAuditService {

    private static final String RESOURCE_TYPE = "PROGRAM_GRADE_SUBJECT";

    private final Audit audit;

    public void recordCreated(ProgramGradeSubject pgs, Long userId) {
        audit.record()
                .custom(CURRICULUM_GRADE_SUBJECT_CREATED, RESOURCE_TYPE,
                        pgs.getId().toString(), pgs.getSubject().getName(),
                        ContentDetails.created(RESOURCE_TYPE, pgs.getId().toString(), pgs.getSubject().getName()))
                .by(userId, null, null, null)
                .commit();
    }

    public void recordCreateFailed(String subjectName, Long userId) {
        audit.record()
                .custom(CURRICULUM_GRADE_SUBJECT_CREATE_FAILED, RESOURCE_TYPE,
                        null, subjectName,
                        ContentDetails.of(RESOURCE_TYPE, null, subjectName, "CREATE_FAILED"))
                .by(userId, null, null, null)
                .commit();
    }

    public void recordUpdated(ProgramGradeSubject pgs, Long userId) {
        audit.record()
                .custom(CURRICULUM_GRADE_SUBJECT_UPDATED, RESOURCE_TYPE,
                        pgs.getId().toString(), pgs.getSubject().getName(),
                        ContentDetails.updated(RESOURCE_TYPE, pgs.getId().toString(),
                                pgs.getSubject().getName()))
                .by(userId, null, null, null)
                .commit();
    }

    public void recordUpdateFailed(ProgramGradeSubject pgs, Long userId) {
        audit.record()
                .custom(CURRICULUM_GRADE_SUBJECT_UPDATE_FAILED, RESOURCE_TYPE,
                        pgs.getId().toString(), pgs.getSubject().getName(),
                        ContentDetails.of(RESOURCE_TYPE, pgs.getId().toString(),
                                pgs.getSubject().getName(), "UPDATE_FAILED"))
                .by(userId, null, null, null)
                .commit();
    }

    public void recordDeleted(ProgramGradeSubject pgs, Long userId) {
        audit.record()
                .custom(CURRICULUM_GRADE_SUBJECT_DELETED, RESOURCE_TYPE,
                        pgs.getId().toString(), pgs.getSubject().getName(),
                        ContentDetails.deleted(RESOURCE_TYPE, pgs.getId().toString(), pgs.getSubject().getName()))
                .by(userId, null, null, null)
                .commit();
    }
}