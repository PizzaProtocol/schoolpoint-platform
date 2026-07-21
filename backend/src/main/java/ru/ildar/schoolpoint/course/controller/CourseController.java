package ru.ildar.schoolpoint.course.controller;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.course.dto.CourseRequest;
import ru.ildar.schoolpoint.course.dto.CourseResponse;
import ru.ildar.schoolpoint.course.service.CourseService;

@RestController
@RequestMapping("/api/v1/courses")
public class CourseController {

    private final CourseService courseService;

    public CourseController(CourseService courseService) {
        this.courseService = courseService;
    }

    @PostMapping
    public ResponseEntity<CourseResponse> createCourse(@Valid @RequestBody CourseRequest request, CurrentUser currentUser) {
        CourseResponse response = courseService.createCourse(request, currentUser);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).COURSE_VIEW)")
    public ResponseEntity<CourseResponse> getCourse(@PathVariable Long id, CurrentUser currentUser) {
        CourseResponse response = courseService.getCourse(id, currentUser);
        return ResponseEntity.ok(response);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).COURSE_EDIT)")
    public ResponseEntity<CourseResponse> updateCourse(
            @PathVariable Long id,
            @Valid @RequestBody CourseRequest request,
            CurrentUser currentUser
    ) {
        CourseResponse response = courseService.updateCourse(id, request, currentUser);
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).COURSE_DELETE)")
    public ResponseEntity<Void> deleteCourse(@PathVariable Long id, CurrentUser currentUser) {
        courseService.deleteCourse(id, currentUser);
        return ResponseEntity.noContent().build();
    }
}
