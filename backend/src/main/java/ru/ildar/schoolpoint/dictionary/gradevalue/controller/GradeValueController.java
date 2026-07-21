package ru.ildar.schoolpoint.dictionary.gradevalue.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.dictionary.gradevalue.dto.CreateGradeValueRequest;
import ru.ildar.schoolpoint.dictionary.gradevalue.dto.GradeValueResponse;
import ru.ildar.schoolpoint.dictionary.gradevalue.service.GradeValueService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/grade-values")
@RequiredArgsConstructor
public class GradeValueController {

    private final GradeValueService service;

    @PostMapping("/{scaleId}")
    public GradeValueResponse create(
            @PathVariable Long scaleId,
            @RequestBody CreateGradeValueRequest request
    ) {
        return service.create(scaleId, request);
    }

    @GetMapping("/{scaleId}")
    public List<GradeValueResponse> getByScale(@PathVariable Long scaleId) {
        return service.getByScale(scaleId);
    }

    @GetMapping
    public List<GradeValueResponse> getAll() {
        return service.getAll();
    }
}
