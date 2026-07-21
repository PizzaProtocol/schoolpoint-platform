package ru.ildar.schoolpoint.grade.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.grade.dto.CreateGradeRequest;
import ru.ildar.schoolpoint.grade.dto.GradeResponse;
import ru.ildar.schoolpoint.grade.dto.UpdateGradeRequest;
import ru.ildar.schoolpoint.grade.entity.GradeEntity;
import ru.ildar.schoolpoint.grade.entity.GradeMapper;
import ru.ildar.schoolpoint.grade.repository.GradeRepository;
import ru.ildar.schoolpoint.grade.validation.GradeValidationService;

@Service
@Transactional
public class GradeCommandService {

    private final GradeRepository gradeRepository;
    private final GradeMapper gradeMapper;
    private final GradeAuthorizationChecker gradeAuthorizationChecker;
    private final GradeLookupService lookupService;
    private final GradeValidationService validationService;
    private final Audit audit;

    @PersistenceContext
    private EntityManager entityManager;

    public GradeCommandService(GradeRepository gradeRepository,
                               GradeMapper gradeMapper,
                               GradeAuthorizationChecker gradeAuthorizationChecker,
                               GradeLookupService lookupService,
                               GradeValidationService validationService,
                               Audit audit) {
        this.gradeRepository = gradeRepository;
        this.gradeMapper = gradeMapper;
        this.gradeAuthorizationChecker = gradeAuthorizationChecker;
        this.lookupService = lookupService;
        this.validationService = validationService;
        this.audit = audit;
    }

    public GradeResponse create(CreateGradeRequest request, CurrentUser currentUser) {
        var user = lookupService.getUserEntity(currentUser.userId());
        var course = lookupService.getCourseEntity(request.courseId());

        gradeAuthorizationChecker.requireCanCreateInCourse(currentUser, course.getTeacher().getId());

        var studentProfile = lookupService.getStudentProfile(request.studentId());
        validationService.validateEnrollment(
                lookupService.isEnrolled(course.getId(), studentProfile.getUser().getId()));

        var student = entityManager.createQuery(
                        "SELECT s FROM StudentProfile s WHERE s.user.id = :userId",
                        ru.ildar.schoolpoint.user.entity.StudentProfile.class)
                .setParameter("userId", request.studentId())
                .getSingleResult();

        var gradeValue = lookupService.getGradeValueEntity(request.gradeValueId());
        validationService.validateActiveGradeValue(gradeValue);

        GradeEntity entity = GradeEntity.createPending(
                course, student, user, gradeValue,
                request.lessonDate(), request.category(),
                request.description(), request.comment()
        );

        try {
            var saved = gradeRepository.save(entity);
            audit.record()
                .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "GRADE", saved.getId().toString(), "Grade",
                        ContentDetails.created("GRADE", saved.getId().toString(), "Grade"))
                .by(currentUser)
                .commit();
            return gradeMapper.toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            throw new BusinessException("Unable to create grade due to conflicting data");
        }
    }

    public GradeResponse approve(Long gradeId, CurrentUser currentUser) {
        var grade = loadGradeEntity(gradeId);
        gradeAuthorizationChecker.requireCanApprove(currentUser, gradeId);
        grade.approve();
        gradeRepository.save(grade);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "GRADE", gradeId.toString(), "Grade",
                    ContentDetails.of("GRADE", gradeId.toString(), "Grade", "APPROVED"))
            .by(currentUser)
            .commit();
        return gradeMapper.toResponse(grade);
    }

    public GradeResponse reject(Long gradeId, CurrentUser currentUser) {
        var grade = loadGradeEntity(gradeId);
        gradeAuthorizationChecker.requireCanReject(currentUser, gradeId);
        grade.reject();
        gradeRepository.save(grade);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "GRADE", gradeId.toString(), "Grade",
                    ContentDetails.of("GRADE", gradeId.toString(), "Grade", "REJECTED"))
            .by(currentUser)
            .commit();
        return gradeMapper.toResponse(grade);
    }

    public GradeResponse update(Long gradeId, UpdateGradeRequest request, CurrentUser currentUser) {
        var grade = loadGradeEntity(gradeId);
        gradeAuthorizationChecker.requireCanUpdate(currentUser, gradeId);

        if (request.gradeValueId() != null) {
            var gradeValue = lookupService.getGradeValueEntity(request.gradeValueId());
            validationService.validateActiveGradeValue(gradeValue);
            grade.changeGradeValue(gradeValue);
        }
        if (request.comment() != null) {
            grade.changeComment(request.comment());
        }
        if (request.description() != null) {
            grade.changeDescription(request.description());
        }
        if (request.category() != null) {
            grade.changeCategory(request.category());
        }
        if (request.lessonDate() != null) {
            grade.changeLessonDate(request.lessonDate());
        }

        gradeRepository.save(grade);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "GRADE", gradeId.toString(), "Grade",
                    ContentDetails.updated("GRADE", gradeId.toString(), "Grade"))
            .by(currentUser)
            .commit();
        return gradeMapper.toResponse(grade);
    }

    private GradeEntity loadGradeEntity(Long gradeId) {
        return gradeRepository.findWithDetailsById(gradeId)
                .orElseThrow(() -> new NotFoundException("Grade not found"));
    }
}
