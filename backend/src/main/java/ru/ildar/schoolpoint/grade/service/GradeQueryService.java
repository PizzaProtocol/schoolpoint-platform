package ru.ildar.schoolpoint.grade.service;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.grade.dto.GradeAuthorizationContext;
import ru.ildar.schoolpoint.grade.dto.GradeResponse;
import ru.ildar.schoolpoint.grade.entity.GradeMapper;
import ru.ildar.schoolpoint.grade.model.GradePrincipal;
import ru.ildar.schoolpoint.grade.model.GradeRole;
import ru.ildar.schoolpoint.grade.policy.GradeVisibilityPolicy;
import ru.ildar.schoolpoint.grade.repository.GradeRepository;

@Service
@Transactional(readOnly = true)
public class GradeQueryService {

    private final GradeRepository gradeRepository;
    private final GradeMapper gradeMapper;
    private final GradeRoleResolver roleResolver;
    private final GradeVisibilityPolicy gradeVisibilityPolicy;

    public GradeQueryService(GradeRepository gradeRepository,
                             GradeMapper gradeMapper,
                             GradeRoleResolver roleResolver,
                             GradeVisibilityPolicy gradeVisibilityPolicy) {
        this.gradeRepository = gradeRepository;
        this.gradeMapper = gradeMapper;
        this.roleResolver = roleResolver;
        this.gradeVisibilityPolicy = gradeVisibilityPolicy;
    }

    public Page<GradeResponse> getAll(CurrentUser currentUser, Pageable pageable) {
        GradeRole role = roleResolver.resolve(currentUser);

        Page<ru.ildar.schoolpoint.grade.projection.GradeProjection> projections = switch (role) {
            case ADMIN -> gradeRepository.findAllProjectionsForAdmin(pageable);
            case TEACHER -> gradeRepository.findProjectionsByTeacherUserId(currentUser.userId(), pageable);
            case STUDENT -> gradeRepository.findProjectionsByStudentUserId(currentUser.userId(), pageable);
            case PARENT -> gradeRepository.findProjectionsByParentUserId(currentUser.userId(), pageable);
        };

        return projections.map(gradeMapper::toResponse);
    }

    public GradeResponse getById(Long id, CurrentUser currentUser) {
        var projection = gradeRepository.findProjectionById(id)
                .orElseThrow(() -> new NotFoundException("Grade not found"));

        var baseData = gradeRepository.findAccessBaseDataByGradeId(id)
                .orElseThrow(() -> new IllegalStateException("Authorization context not found for existing grade"));

        var parentIds = gradeRepository.findParentUserIdsByGradeId(id);
        var context = new GradeAuthorizationContext(
                baseData.studentUserId(),
                baseData.courseTeacherId(),
                parentIds
        );

        GradeRole role = roleResolver.resolve(currentUser);
        GradePrincipal principal = new GradePrincipal(currentUser.userId(), role);

        if (!gradeVisibilityPolicy.canView(principal, context)) {
            throw new AccessDeniedException("You do not have permission to view this grade");
        }

        return gradeMapper.toResponse(projection);
    }
}
