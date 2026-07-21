package ru.ildar.schoolpoint.assessment.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.assessment.application.dto.TagResponse;
import ru.ildar.schoolpoint.assessment.domain.TagEntity;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/tags")
@RequiredArgsConstructor
public class TagController {

    private final TagRepository tagRepository;

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TAG_VIEW)")
    public ResponseEntity<List<TagResponse>> listTags() {
        List<TagResponse> tags = tagRepository.findAll().stream()
                .map(t -> new TagResponse(t.getId(), t.getName(), t.getColor()))
                .toList();
        return ResponseEntity.ok(tags);
    }

    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TAG_MANAGE)")
    public ResponseEntity<TagResponse> createTag(@Valid @RequestBody CreateTagRequest request) {
        TagEntity tag = tagRepository.save(new TagEntity(request.name(), request.color()));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new TagResponse(tag.getId(), tag.getName(), tag.getColor()));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).TAG_MANAGE)")
    public ResponseEntity<Void> deleteTag(@PathVariable UUID id) {
        TagEntity tag = tagRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Tag not found"));
        tagRepository.delete(tag);
        return ResponseEntity.noContent().build();
    }

    record CreateTagRequest(String name, String color) {
    }
}
