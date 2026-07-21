package ru.ildar.schoolpoint.grade.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.course.repository.CourseRepository;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;
import ru.ildar.schoolpoint.dictionary.gradevalue.repository.GradeValueRepository;
import ru.ildar.schoolpoint.grade.entity.CourseEntity;
import ru.ildar.schoolpoint.grade.repository.CourseStudentRepository;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@Component
public class GradeLookupService {

    private final UserRepository userRepository;
    private final CourseRepository courseRepository;
    private final StudentProfileRepository studentProfileRepository;
    private final CourseStudentRepository courseStudentRepository;
    private final GradeValueRepository gradeValueRepository;

    public GradeLookupService(UserRepository userRepository,
                              CourseRepository courseRepository,
                              StudentProfileRepository studentProfileRepository,
                              CourseStudentRepository courseStudentRepository,
                              GradeValueRepository gradeValueRepository) {
        this.userRepository = userRepository;
        this.courseRepository = courseRepository;
        this.studentProfileRepository = studentProfileRepository;
        this.courseStudentRepository = courseStudentRepository;
        this.gradeValueRepository = gradeValueRepository;
    }

    public UserEntity getUserEntity(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("User not found"));
    }

    public CourseEntity getCourseEntity(Long courseId) {
        return courseRepository.findById(courseId)
                .orElseThrow(() -> new NotFoundException("Course not found"));
    }

    public StudentProfileEntity getStudentProfile(Long studentUserId) {
        return studentProfileRepository.findByUser_Id(studentUserId)
                .orElseThrow(() -> new NotFoundException("Student not found"));
    }

    public boolean isEnrolled(Long courseId, Long studentUserId) {
        return courseStudentRepository.existsByCourseIdAndStudent_User_IdAndActiveTrue(courseId, studentUserId);
    }

    public GradeValueEntity getGradeValueEntity(Long gradeValueId) {
        return gradeValueRepository.findById(gradeValueId)
                .orElseThrow(() -> new NotFoundException("Grade value not found"));
    }
}
