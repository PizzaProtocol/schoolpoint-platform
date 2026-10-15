package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.education.domain.model.LessonEditorState;

import java.util.Optional;

public interface EducationLessonEditorStateRepository extends JpaRepository<LessonEditorState, Long> {

    Optional<LessonEditorState> findByUserIdAndLessonIdAndIsDeletedFalse(Long userId, Long lessonId);

    /**
     * Race-free upsert персонального состояния (один оператор, без
     * read-modify-write): параллельные PUT одного пользователя не могут
     * нарушить частичный уникальный индекс дубликатом строки.
     */
    @Modifying
    @Query(value = """
            INSERT INTO lesson_editor_state
                (user_id, lesson_id, expanded_pdf_block_id,
                 created_at, updated_at, created_by, updated_by, version, is_deleted)
            VALUES (:userId, :lessonId, :blockId,
                    now(), now(), :userId, :userId, 0, false)
            ON CONFLICT (user_id, lesson_id) WHERE is_deleted = false
            DO UPDATE SET expanded_pdf_block_id = EXCLUDED.expanded_pdf_block_id,
                          updated_at = now(),
                          updated_by = EXCLUDED.updated_by,
                          version = lesson_editor_state.version + 1
            """, nativeQuery = true)
    void upsert(@Param("userId") Long userId,
                @Param("lessonId") Long lessonId,
                @Param("blockId") String blockId);

    /**
     * Race-free upsert активного документа общей панели (PDF | EPUB, V195):
     * тот же атомарный паттерн, пишет kind + оба id + прогресс EPUB одним
     * оператором. Вызывающий сервис гарантирует взаимоисключение видов
     * (открыт ровно один документ либо ни одного).
     */
    @Modifying
    @Query(value = """
            INSERT INTO lesson_editor_state
                (user_id, lesson_id, expanded_block_kind, expanded_pdf_block_id,
                 expanded_epub_block_id, epub_location,
                 created_at, updated_at, created_by, updated_by, version, is_deleted)
            VALUES (:userId, :lessonId, :kind, :pdfBlockId,
                    :epubBlockId, :epubLocation,
                    now(), now(), :userId, :userId, 0, false)
            ON CONFLICT (user_id, lesson_id) WHERE is_deleted = false
            DO UPDATE SET expanded_block_kind = EXCLUDED.expanded_block_kind,
                          expanded_pdf_block_id = EXCLUDED.expanded_pdf_block_id,
                          expanded_epub_block_id = EXCLUDED.expanded_epub_block_id,
                          epub_location = EXCLUDED.epub_location,
                          updated_at = now(),
                          updated_by = EXCLUDED.updated_by,
                          version = lesson_editor_state.version + 1
            """, nativeQuery = true)
    void upsertDocument(@Param("userId") Long userId,
                        @Param("lessonId") Long lessonId,
                        @Param("kind") String kind,
                        @Param("pdfBlockId") String pdfBlockId,
                        @Param("epubBlockId") String epubBlockId,
                        @Param("epubLocation") String epubLocation);

    /**
     * Очищает EPUB-сторону состояния (для legacy PDF-пути, который пишет
     * только pdf-колонку через {@link #upsert}): сохраняет инвариант
     * «один активный документ» и для старых клиентов.
     */
    @Modifying
    @Query(value = """
            UPDATE lesson_editor_state
               SET expanded_block_kind = 'PDF',
                   expanded_epub_block_id = NULL,
                   epub_location = NULL,
                   updated_at = now(),
                   version = version + 1
             WHERE user_id = :userId
               AND lesson_id = :lessonId
               AND is_deleted = false
            """, nativeQuery = true)
    void clearEpubState(@Param("userId") Long userId,
                        @Param("lessonId") Long lessonId);
}
