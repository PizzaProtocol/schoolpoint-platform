package ru.ildar.schoolpoint.grade.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.grade.dto.GradeAuthorizationContext;
import ru.ildar.schoolpoint.grade.repository.GradeRepository;

@Component
@RequiredArgsConstructor
public class GradeAuthorizationContextLoader {

    private final GradeRepository gradeRepository;

    public GradeAuthorizationContext load(Long gradeId) {
        var baseData = gradeRepository.findAccessBaseDataByGradeId(gradeId)
                .orElseThrow(() -> new NotFoundException("Grade not found"));
        var parentIds = gradeRepository.findParentUserIdsByGradeId(gradeId);
        return new GradeAuthorizationContext(
                baseData.studentUserId(),
                baseData.courseTeacherId(),
                parentIds
        );
    }

}
