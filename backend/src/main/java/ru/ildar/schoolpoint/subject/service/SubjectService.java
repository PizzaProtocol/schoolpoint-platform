package ru.ildar.schoolpoint.subject.service;

import lombok.AllArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.subject.dto.CreateCourseRequest;
import ru.ildar.schoolpoint.grade.entity.CourseEntity;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;
import ru.ildar.schoolpoint.dictionary.gradescale.repository.GradeScaleRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;
import ru.ildar.schoolpoint.grade.repository.GradeCourseRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectTypeRepository;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.Locale;

@AllArgsConstructor
public class SubjectService {
    private final SubjectRepository subjectRepository;
    private final SubjectTypeRepository subjectTypeRepository;
    private final GradeCourseRepository courseRepository;
    private final UserRepository userRepository;
    private final GradeScaleRepository gradeScaleRepository;


    @Transactional
    public CourseEntity create(CreateCourseRequest request) {
        var normalized = normalize(request.name());
        var subject = resolveSubject(normalized, request.typeId());

        var teacher = userRepository.findById(request.teacherId())
                .orElseThrow(() -> new NotFoundException("Teacher not found"));

        if (teacher.getRole() == null || teacher.getRole().getCode() != RoleCode.TEACHER) {
            throw new BusinessException("User is not a teacher");
        }

        if (courseRepository.existsBySubject_IdAndTeacher_Id(subject.getId(), teacher.getId())) {
            throw new BusinessException("Subject already assigned to teacher");
        }

        var course = new CourseEntity();
        course.setSubject(subject);
        course.setTeacher(teacher);
        GradeScaleEntity defaultScale = gradeScaleRepository.findFirstByActiveTrue();
        if (defaultScale == null) {
            throw new BusinessException("No active grade scale found. Please create a grade scale first.");
        }
        course.setScale(defaultScale);

        try {
            return courseRepository.save(course);
        } catch (DataIntegrityViolationException e) {
            throw new BusinessException("Course already exists");
        }
    }

    @Transactional
    public CourseEntity update(Long courseId, CreateCourseRequest request) {
        var normalized = normalize(request.name());

        var course = courseRepository.findById(courseId)
                .orElseThrow(() -> new NotFoundException("Course not found"));

        var teacher = userRepository.findById(request.teacherId())
                .orElseThrow(() -> new NotFoundException("Teacher not found"));

        if (teacher.getRole() == null || teacher.getRole().getCode() != RoleCode.TEACHER) {
            throw new BusinessException("User is not a teacher");
        }

        SubjectEntity subject = course.getSubject();
        if (!normalized.equalsIgnoreCase(course.getSubject().getName())) {
            subject = resolveSubject(normalized, request.typeId());
        } else if (!course.getSubject().getType().getId().equals(request.typeId())) {
            subject = resolveSubject(normalized, request.typeId());
        }

        course.setSubject(subject);
        course.setTeacher(teacher);

        try {
            return courseRepository.save(course);
        } catch (DataIntegrityViolationException e) {
            throw new BusinessException("Course already exists");
        }
    }



    private String normalize(String name) {
        if (name == null || name.isBlank()) {
            throw new BusinessException("Subject name is required");
        }
        return name.trim().toLowerCase(Locale.ROOT);
    }

    private SubjectEntity resolveSubject(String normalized, Long typeId) {
        SubjectTypeEntity type = subjectTypeRepository.findById(typeId)
                .orElseThrow(() -> new BusinessException("Subject type not found"));

        if (!type.getIsActive()) {
            throw new BusinessException("Subject type is inactive");
        }

        return subjectRepository.findByNameIgnoreCaseAndType(normalized, type)
                .orElseGet(() -> {
                    try {
                        var entity = SubjectEntity.create(normalized, type);
                        return subjectRepository.save(entity);
                    } catch (DataIntegrityViolationException e) {
                        return subjectRepository.findByNameIgnoreCaseAndType(normalized, type)
                                .orElseThrow(() -> new BusinessException("Failed to resolve subject"));
                    }
                });
    }

    @Transactional(readOnly = true)
    public CourseEntity getById(Long id) {
        return courseRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Course not found"));
    }

    @Transactional(readOnly = true)
    public SubjectEntity getSubjectById(Long id) {
        return subjectRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found"));
    }
}
