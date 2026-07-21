package ru.ildar.schoolpoint.dictionary.gradescale.controller;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.CreateGradeScaleRequest;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.GradeScaleResponse;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.PatchGradeScaleRequest;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.UpdateGradeScaleRequest;
import ru.ildar.schoolpoint.dictionary.gradescale.service.GradeScaleService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/grade-scales")
public class GradeScaleController {

    private final GradeScaleService service;
    public GradeScaleController(GradeScaleService service) {
        this.service = service;
    }
    @GetMapping
    public List<GradeScaleResponse> getAll() {
        return service.getAll();
    }
    @PostMapping
    public GradeScaleResponse create(@RequestBody @Valid CreateGradeScaleRequest request) {
        return service.create(request);
    }
    @PutMapping("/{id}")
    public GradeScaleResponse update(
            @PathVariable Long id,
            @RequestBody @Valid UpdateGradeScaleRequest request
    ) {
        return service.update(id, request);
    }
    @PatchMapping("/{id}")
    public GradeScaleResponse patch(
            @PathVariable Long id,
            @RequestBody PatchGradeScaleRequest request
    ) {
        return service.patch(id, request);
    }
}



