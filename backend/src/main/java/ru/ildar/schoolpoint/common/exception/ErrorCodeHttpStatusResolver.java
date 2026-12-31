package ru.ildar.schoolpoint.common.exception;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;

@Component
public class ErrorCodeHttpStatusResolver {

    private final Map<String, HttpStatus> mappings;

    public ErrorCodeHttpStatusResolver() {
        Map<String, HttpStatus> map = new HashMap<>();
        map.put("NOT_FOUND", HttpStatus.NOT_FOUND);
        map.put("FORBIDDEN", HttpStatus.FORBIDDEN);
        map.put("ACCESS_DENIED", HttpStatus.FORBIDDEN);
        map.put("UNAUTHORIZED", HttpStatus.UNAUTHORIZED);
        map.put("INVALID_ID", HttpStatus.BAD_REQUEST);
        map.put("BUSINESS_ERROR", HttpStatus.BAD_REQUEST);
        map.put("BUSINESS_CONFLICT", HttpStatus.CONFLICT);
        map.put("DOCUMENT_INVALID", HttpStatus.BAD_REQUEST);
        map.put("EDUCATION_SYSTEM_NOT_FOUND", HttpStatus.BAD_REQUEST);
        map.put("RESOURCE_HAS_ACTIVE_CHILDREN", HttpStatus.CONFLICT);
        map.put("PROGRAM_EDUCATION_SYSTEM_REQUIRED", HttpStatus.CONFLICT);
        map.put("PROGRAM_MUST_HAVE_GRADES", HttpStatus.CONFLICT);
        map.put("GRADE_MUST_HAVE_SUBJECTS", HttpStatus.CONFLICT);
        // Legacy Curriculum codes: 409 contract retained for backward compatibility and future throw-sites
        // (covered by GlobalExceptionHandlerTest until used; see EDUCATION_DOMAIN_ARCHITECTURE.md, #18).
        map.put("CURRICULUM_PUBLISHED_DELETE_FORBIDDEN", HttpStatus.CONFLICT);
        map.put("CURRICULUM_MUST_HAVE_TOPICS", HttpStatus.CONFLICT);
        map.put("CURRICULUM_RESTORE_CONFLICT", HttpStatus.CONFLICT);
        map.put("PROGRAM_GRADE_SUBJECT_INACTIVE", HttpStatus.CONFLICT);
        map.put("PROGRAM_GRADE_SUBJECT_DUPLICATE", HttpStatus.CONFLICT);
        map.put("PROGRAM_GRADE_SUBJECT_SORT_ORDER_CONFLICT", HttpStatus.CONFLICT);
        map.put("PROGRAM_STRUCTURE_READ_ONLY", HttpStatus.CONFLICT);
        map.put("PROGRAM_NOT_PUBLISHED", HttpStatus.CONFLICT);
        map.put("PROGRAM_DELETE_PUBLISHED_FORBIDDEN", HttpStatus.CONFLICT);
        map.put("APPROVAL_ILLEGAL_TRANSITION", HttpStatus.BAD_REQUEST);
        map.put("APPROVAL_EXECUTION_ERROR", HttpStatus.INTERNAL_SERVER_ERROR);
        map.put("APPROVAL_HANDLER_NOT_FOUND", HttpStatus.BAD_REQUEST);
        map.put("APPROVAL_INVALID_PAYLOAD", HttpStatus.BAD_REQUEST);
        map.put("APPROVAL_ALREADY_IMPLEMENTED", HttpStatus.CONFLICT);
        map.put("APPROVAL_DUPLICATE_REQUEST", HttpStatus.CONFLICT);
        map.put("VERSION_NOT_PUBLISHED", HttpStatus.CONFLICT);
        map.put("DRAFT_REQUIRED", HttpStatus.CONFLICT);
        map.put("PROGRAM_DRAFT_ALREADY_EXISTS", HttpStatus.CONFLICT);
        map.put("deletion-job-already-active", HttpStatus.CONFLICT);
        this.mappings = Map.copyOf(map);
    }

    public HttpStatus resolve(String errorCode) {
        return mappings.getOrDefault(errorCode, HttpStatus.INTERNAL_SERVER_ERROR);
    }
}
