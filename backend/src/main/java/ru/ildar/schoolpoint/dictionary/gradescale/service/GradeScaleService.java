package ru.ildar.schoolpoint.dictionary.gradescale.service;

import ru.ildar.schoolpoint.dictionary.gradescale.dto.CreateGradeScaleRequest;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.GradeScaleResponse;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.PatchGradeScaleRequest;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.UpdateGradeScaleRequest;

import java.util.List;

public interface GradeScaleService {

    List<GradeScaleResponse> getAll();

    GradeScaleResponse create(CreateGradeScaleRequest request);

    GradeScaleResponse update(Long id, UpdateGradeScaleRequest request);

    GradeScaleResponse patch(Long id, PatchGradeScaleRequest request);
}