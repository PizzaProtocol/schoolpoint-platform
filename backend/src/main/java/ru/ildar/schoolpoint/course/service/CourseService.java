package ru.ildar.schoolpoint.course.service;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.service.AuthorizationService;
import ru.ildar.schoolpoint.course.dto.CourseRequest;
import ru.ildar.schoolpoint.course.dto.CourseResponse;
import ru.ildar.schoolpoint.course.repository.CourseRepository;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;
import ru.ildar.schoolpoint.dictionary.gradescale.repository.GradeScaleRepository;
import ru.ildar.schoolpoint.grade.entity.CourseEntity;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@Service
@Transactional
@RequiredArgsConstructor
public class CourseService {

    private final CourseRepository courseRepository;
    private final SubjectRepository subjectRepository;
    private final GradeScaleRepository gradeScaleRepository;
    private final AuthorizationService authorizationService;
    private final UserRepository userRepository;
    private final Audit audit;

    public CourseResponse createCourse(CourseRequest request, CurrentUser currentUser) {
        authorizationService.requirePermission(currentUser, PermissionCode.COURSE_CREATE);

        SubjectEntity subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new EntityNotFoundException("Subject not found"));
        GradeScaleEntity scale = gradeScaleRepository.findById(request.scaleId())
                .orElseThrow(() -> new EntityNotFoundException("Grade scale not found"));

        UserEntity teacher = userRepository.findById(currentUser.userId())
                .orElseThrow(() -> new EntityNotFoundException("Teacher not found"));

        CourseEntity course = new CourseEntity();
         course.setTeacher(teacher);
         course.setSubject(subject);
         course.setScale(scale);

        CourseEntity saved = courseRepository.save(course);

        audit.record()
            .created(saved)
            .by(currentUser)
            .commit();

        return new CourseResponse(saved.getId(), saved.getSubject().getName(), saved.getTeacher().getId());
    }

    public CourseResponse getCourse(Long id, CurrentUser currentUser) {
        CourseEntity course = courseRepository.findById(id)
                 .orElseThrow(() -> new EntityNotFoundException("Course not found"));

        authorizationService.requireOwnership(currentUser, course.getTeacher().getId());

        return new CourseResponse(course.getId(), course.getSubject().getName(), course.getTeacher().getId());
    }

    public CourseResponse updateCourse(Long id, CourseRequest request, CurrentUser currentUser) {
        CourseEntity course = courseRepository.findById(id)
                 .orElseThrow(() -> new EntityNotFoundException("Course not found"));

        authorizationService.requireOwnership(currentUser, course.getTeacher().getId());

        GradeScaleEntity scale = gradeScaleRepository.findById(request.scaleId())
                .orElseThrow(() -> new EntityNotFoundException("Grade scale not found"));

        course.setScale(scale);

        CourseEntity updated = courseRepository.save(course);

        audit.record()
            .updated(updated)
            .by(currentUser)
            .commit();

        return new CourseResponse(updated.getId(), updated.getSubject().getName(), updated.getTeacher().getId());
    }

    public void deleteCourse(Long id, CurrentUser currentUser) {
        CourseEntity course = courseRepository.findById(id)
                 .orElseThrow(() -> new EntityNotFoundException("Course not found"));

        authorizationService.requireOwnership(currentUser, course.getTeacher().getId());

        course.setActive(false);
        courseRepository.save(course);

        audit.record()
            .deleted(course)
            .by(currentUser)
            .commit();
    }
}