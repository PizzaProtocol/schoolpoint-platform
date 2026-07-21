package ru.ildar.schoolpoint.grade.service;

import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ForbiddenException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.security.CurrentUserProvider;
import ru.ildar.schoolpoint.grade.dto.CreateGradeRequest;
import ru.ildar.schoolpoint.grade.dto.GradeResponse;
import ru.ildar.schoolpoint.grade.entity.GradeEntity;
import ru.ildar.schoolpoint.grade.entity.GradeStatus;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;
import ru.ildar.schoolpoint.grade.entity.GradeCategory;
import ru.ildar.schoolpoint.grade.mapper.GradeMapper;
import ru.ildar.schoolpoint.grade.repository.GradeRepository;
import ru.ildar.schoolpoint.dictionary.gradevalue.repository.GradeValueRepository;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.time.LocalDate;

@Service
public class GradeService {
    private static final Logger log = LoggerFactory.getLogger(GradeService.class);
    private final GradeRepository gradeRepository;
    private final GradeMapper gradeMapper;
    private final CurrentUserProvider currentUserProvider;
    private final GradeValueRepository gradeValueRepository;

    public GradeService(GradeRepository gradeRepository,
                        CurrentUserProvider currentUserProvider,
                        GradeValueRepository gradeValueRepository) {
        this.gradeRepository = gradeRepository;
        this.gradeMapper = new GradeMapper();
        this.currentUserProvider = currentUserProvider;
        this.gradeValueRepository = gradeValueRepository;
    }

    @Transactional(readOnly = true)
    public Page<GradeResponse> getAll(Pageable pageable) {
        return gradeRepository.findAll(pageable)
                .map(gradeMapper::toResponse);
    }

    @Transactional
    public GradeResponse create(CreateGradeRequest request) {
        var currentUser = currentUserProvider.getCurrentUser();

        var entity = buildGradeEntity(request, currentUser);

        try {
            var saved = gradeRepository.save(entity);
            return gradeMapper.toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            // Настоящая гарантия — уникальный индекс в БД
            throw new BusinessException("Grade already exists for this student, course, lesson date, and category");
        }
    }

    private GradeEntity buildGradeEntity(CreateGradeRequest request, UserEntity currentUser) {
        var entity = new GradeEntity();
        entity.setCreatedBy(currentUser);
        entity.setComment(request.comment());
        entity.setLessonDate(resolveLessonDate(request));
        entity.setDescription(normalizeDescription(request.description()));
        entity.setCategory(resolveCategory(request));

        var gradeValue = getGradeValue(request.gradeValueId());
        validateGradeValue(gradeValue);
        entity.setGradeValue(gradeValue);

        entity.setStatus(determineStatus(currentUser));

        return entity;
    }

    private String normalizeDescription(String description) {
        return (description == null || description.isBlank())
                ? null
                : description.trim();
    }

    private LocalDate resolveLessonDate(CreateGradeRequest request) {
        return request.lessonDate() != null ? request.lessonDate() : LocalDate.now();
    }

    private GradeCategory resolveCategory(CreateGradeRequest request) {
        return request.category() != null ? request.category() : GradeCategory.CLASSWORK;
    }

    private GradeValueEntity getGradeValue(Long id) {
        return gradeValueRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Grade value not found"));
    }

    private void validateGradeValue(GradeValueEntity gradeValue) {
        if (!gradeValue.isActive()) {
            throw new BusinessException("Grade value is inactive");
        }

        if (!gradeValue.getScale().isActive()) {
            throw new BusinessException("Grade scale is inactive");
        }
    }

    private GradeEntity getPendingGrade(Long id) {
        var grade = gradeRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Grade not found"));

        if (grade.getStatus() != GradeStatus.PENDING) {
            throw new BusinessException("Grade is not pending");
        }

        return grade;
    }

    private void validateModerator(UserEntity user) {
        var role = user.getRole();
        if (role == null || (role.getCode() != RoleCode.TEACHER && role.getCode() != RoleCode.PARENT)) {
            throw new ForbiddenException("User cannot perform this action");
        }
    }

    private GradeStatus determineStatus(UserEntity currentUser) {
        return currentUser.getRole() != null && currentUser.getRole().getCode() == RoleCode.STUDENT
            ? GradeStatus.PENDING : GradeStatus.APPROVED;
    }

    @Transactional
    public GradeResponse approve(Long gradeId) {
        var currentUser = currentUserProvider.getCurrentUser();
        var grade = gradeRepository.findById(gradeId)
                .orElseThrow(() -> new NotFoundException("Grade not found"));
        validateModerator(currentUser);

        if (grade.getStatus() == GradeStatus.APPROVED) {
            log.warn("Grade {} already approved. Skipping duplicate approve.", gradeId);
            return gradeMapper.toResponse(grade);
        }

        if (grade.getStatus() == GradeStatus.REJECTED) {
            throw new BusinessException("Cannot approve rejected grade");
        }

        grade.setStatus(GradeStatus.APPROVED);

        return gradeMapper.toResponse(grade);
    }

    @Transactional
    public GradeResponse reject(Long gradeId) {
        var currentUser = currentUserProvider.getCurrentUser();
        var grade = gradeRepository.findById(gradeId)
                .orElseThrow(() -> new NotFoundException("Grade not found"));
        validateModerator(currentUser);

        if (grade.getStatus() == GradeStatus.REJECTED) {
            log.warn("Grade {} already rejected. Skipping duplicate reject.", gradeId);
            return gradeMapper.toResponse(grade);
        }

        if (grade.getStatus() == GradeStatus.APPROVED) {
            throw new BusinessException("Cannot reject approved grade");
        }

        grade.setStatus(GradeStatus.REJECTED);

        return gradeMapper.toResponse(grade);
    }
}
