package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.hibernate.Hibernate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;

/**
 * Единая точка входа для механизма ADR-014 Copy-on-Write.
 * <p>
 * Отвечает <b>только</b> за определение рабочей {@link Program}:
 * <ul>
 *   <li>Если программа не опубликована — возвращает оригинал</li>
 *   <li>Если опубликована — находит или создаёт Draft и возвращает его</li>
 * </ul>
 * <p>
 * <b>Не знает</b> о Topic, Lesson, Activity, ProgramGrade, ProgramGradeSubject.
 * Навигация по иерархии сущностей — ответственность соответствующих сервисов.
 * <p>
 * <b>Concurrency:</b> Используется pessimistic lock ({@code findActiveDraftForUpdate})
 * в сочетании с unique constraint {@code uq_one_active_draft_per_program}
 * для гарантии создания не более одного Draft на программу.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class EditableStructureResolver {

    private static final String PROGRAM_STRUCTURE_READ_ONLY = "PROGRAM_STRUCTURE_READ_ONLY";

    private final EducationProgramRepository programRepository;
    private final ProgramDraftFactory programDraftFactory;

    /**
     * Разрешает Program для редактирования.
     * <p>
     * Если программа опубликована — находит или создаёт Draft
     * и возвращает его. Если не опубликована — возвращает оригинал.
     *
     * @param source исходная программа
     * @param userId ID текущего пользователя (для создания Draft)
     * @return разрешённая программа (Draft или оригинал)
     * @throws ConflictException если программа архивирована
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Program resolveProgram(Program source, Long userId) {
        if (source.isArchived()) {
            throw new ConflictException(
                    "Program " + source.getId() + " is archived and cannot be modified.",
                    PROGRAM_STRUCTURE_READ_ONLY);
        }
        if (!source.isPublished()) {
            return source;
        }
        Program draft = findOrCreateDraft(source, userId);
        Hibernate.initialize(draft.getEducationSystem());
        return draft;
    }

    private Program findOrCreateDraft(Program source, Long userId) {
        return programRepository
                .findActiveDraftForUpdate(source.getId())
                .orElseGet(() -> {
                    log.info("Creating draft for published program: sourceId={} userId={}",
                            source.getId(), userId);
                    return programDraftFactory.createDraft(source, userId);
                });
    }
}
