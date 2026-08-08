package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.util.List;

/**
 * Проверка готовности содержимого образовательной программы к публикации.
 * <p>
 * Программа может быть опубликована только если у неё есть хотя бы один
 * активный класс, и в каждом таком классе — хотя бы один активный предмет
 * (Program → Grade → Subject).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProgramContentReadinessService {

    private final ProgramGradeRepository programGradeRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;

    /**
     * Проверяет, что программа готова к публикации по своему содержимому.
     *
     * @param programId идентификатор программы
     * @throws ConflictException если программа не содержит классов или класс без предметов
     */
    public void ensurePublishable(Long programId) {
        List<ProgramGrade> grades = programGradeRepository.findByProgramIdAndIsDeletedFalse(programId);
        if (grades.isEmpty()) {
            throw new ConflictException(
                    "Cannot publish program without grade levels. Add at least one grade level first.",
                    "PROGRAM_MUST_HAVE_GRADES"
            );
        }
        for (ProgramGrade grade : grades) {
            if (!programGradeSubjectRepository.existsByProgramGradeIdAndIsDeletedFalse(grade.getId())) {
                throw new ConflictException(
                        "Cannot publish program: grade level '" + grade.getGradeLevel().getName() + "' has no subjects. Add subjects first.",
                        "GRADE_MUST_HAVE_SUBJECTS"
                );
            }
        }
    }
}