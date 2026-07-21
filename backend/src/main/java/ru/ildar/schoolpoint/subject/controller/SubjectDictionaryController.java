package ru.ildar.schoolpoint.subject.controller;

import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
 import ru.ildar.schoolpoint.subject.dto.CreateSubjectRequest;
 import ru.ildar.schoolpoint.subject.dto.PatchSubjectRequest;
 import ru.ildar.schoolpoint.subject.dto.SubjectResponse;
 import ru.ildar.schoolpoint.subject.dto.UpdateSubjectRequest;
 import ru.ildar.schoolpoint.subject.service.SubjectDictionaryService;

import jakarta.validation.Valid;

@RequiredArgsConstructor
@Validated
// Disabled: duplicate with ru.ildar.schoolpoint.subjects.controller.SubjectController
// @RestController
// @RequestMapping("/api/v1/subjects")
public class SubjectDictionaryController {

    private final SubjectDictionaryService subjectDictionaryService;

    @GetMapping
    public Page<SubjectResponse> getAll(
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20, sort = "name") Pageable pageable
    ) {
        return subjectDictionaryService.search(search, pageable);
    }

    @GetMapping("/{id}")
    public SubjectResponse getById(@PathVariable @Positive Long id) {
        return subjectDictionaryService.getById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SubjectResponse create(
            @RequestBody(required = true) @Valid CreateSubjectRequest request
    ) {
        return subjectDictionaryService.create(request);
    }

     @PutMapping("/{id}")
     public SubjectResponse update(
             @PathVariable @Positive Long id,
             @RequestBody(required = true) @Valid UpdateSubjectRequest request
     ) {
         return subjectDictionaryService.update(id, request);
     }

     @PatchMapping("/{id}")
     public SubjectResponse partialUpdate(
             @PathVariable @Positive Long id,
             @RequestBody @Valid PatchSubjectRequest request
     ) {
         return subjectDictionaryService.partialUpdate(id, request);
     }

     @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable @Positive Long id) {
        subjectDictionaryService.delete(id);
    }
}
