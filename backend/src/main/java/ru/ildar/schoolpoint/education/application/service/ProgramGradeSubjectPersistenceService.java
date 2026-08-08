package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

/**
 * Единственный персистентный фасад агрегата {@link ProgramGradeSubject}.
 * <p>
 * Инкапсулирует <b>все</b> операции JPA-сохранения {@link ProgramGradeSubject}.
 * Бизнес-сервисы не знают репозиторий и не вызывают {@code save} напрямую.
 */
@Service
@RequiredArgsConstructor
public class ProgramGradeSubjectPersistenceService {

    private final ProgramGradeSubjectRepository programGradeSubjectRepository;

    public ProgramGradeSubject save(ProgramGradeSubject pgs) {
        return programGradeSubjectRepository.save(pgs);
    }

    /**
     * Загружает не удалённый {@link ProgramGradeSubject} или бросает 404.
     */
    public ProgramGradeSubject requireNotDeleted(Long id) {
        return programGradeSubjectRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("ProgramGradeSubject not found: " + id));
    }
}