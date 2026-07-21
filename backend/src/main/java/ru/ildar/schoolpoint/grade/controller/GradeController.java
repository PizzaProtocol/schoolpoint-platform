package ru.ildar.schoolpoint.grade.controller;

import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.grade.dto.CreateGradeRequest;
import ru.ildar.schoolpoint.grade.dto.GradeResponse;
import ru.ildar.schoolpoint.grade.service.GradeService;

@RestController
@RequestMapping("/api/v1/grades")
public class GradeController {

    private final GradeService gradeService;
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(GradeController.class);

    public GradeController(GradeService gradeService) {
        this.gradeService = gradeService;
    }

    @GetMapping
    public ResponseEntity<Page<GradeResponse>> getGrades(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ){
        Page<GradeResponse> grades =
            gradeService.getAll(PageRequest.of(page, size, Sort.by("createdAt").descending()));

        return ResponseEntity.ok(grades);
    }

    @PostMapping
    public ResponseEntity<GradeResponse> create(@RequestBody @Valid CreateGradeRequest request) {
        log.info("Creating grade: studentId={}, courseId={}, gradeValueId={}",
                request.studentId(),
                request.courseId(),
                request.gradeValueId());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(gradeService.create(request));
    }

    @PostMapping("/{id}/approve")
    public ResponseEntity<GradeResponse> approve(@PathVariable Long id) {
        log.info("Approving grade id={}", id);
        return ResponseEntity.ok(gradeService.approve(id));
    }

    @PostMapping("/{id}/reject")
    public ResponseEntity<GradeResponse> reject(@PathVariable Long id) {
        log.info("Rejecting grade id={}", id);
        return ResponseEntity.ok(gradeService.reject(id));
    }
}
