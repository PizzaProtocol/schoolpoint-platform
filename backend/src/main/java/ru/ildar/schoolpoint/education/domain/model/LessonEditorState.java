package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

import java.util.Objects;

/**
 * Персональное UI-состояние редактора урока (per-user, per-lesson).
 * <p>
 * Хранится развёрнутый документ панели ({@code expandedPdfBlockId} /
 * {@code expandedEpubBlockId} + дискриминатор {@code expandedBlockKind}:
 * один активный документ на (user, lesson)) и персональный прогресс
 * чтения EPUB ({@code epubLocation}). Прогресс принадлежит открытому
 * EPUB-документу и очищается вместе с ним (слот один, без истории).
 * <p>
 * Владение (см. ADR-011): состояние принадлежит паре (пользователь, урок),
 * а НЕ общему документу урока. Общий черновик ({@code lesson_document})
 * версионируется, участвует в optimistic locking и копируется в immutable
 * PUBLISHED-снапшоты — персональное состояние зрителя не должно создавать
 * версии, конфликты и следы в публикациях, а также затираться соавторами
 * (last-writer-wins общего документа).
 * <p>
 * Семантика:
 * <ul>
 *   <li>отсутствие строки = ничего не развёрнуто (lazy default, без backfill);</li>
 *   <li>значение, указывающее на несуществующий/не-PDF блок, читатели
 *       трактуют как отсутствие (панель не открывается); запись таких
 *       значений не производится сверх синтаксической проверки UUID;</li>
 *   <li>записи одного пользователя недоступны другим (userId всегда берётся
 *       из аутентификации, никогда из запроса);</li>
 *   <li>строка жёстко привязана к жизненному циклу урока
 *       (FK {@code ON DELETE CASCADE}).</li>
 * </ul>
 */
@Entity
@Table(name = "lesson_editor_state")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class LessonEditorState extends ContentBaseEntity {

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id", nullable = false)
    private Lesson lesson;

    @Column(name = "expanded_pdf_block_id", length = 36)
    private String expandedPdfBlockId;

    /**
     * Дискриминатор активного документа панели: {@code PDF} | {@code EPUB}.
     * {@code null} = legacy-строка (читается по {@code expandedPdfBlockId},
     * как до V195).{@link LessonEditorStateService} поддерживает инвариант
     * «один активный документ»: установка одного вида очищает другой.
     */
    @Column(name = "expanded_block_kind", length = 16)
    private String expandedBlockKind;

    @Column(name = "expanded_epub_block_id", length = 36)
    private String expandedEpubBlockId;

    /**
     * Персональный прогресс чтения открытого EPUB (opaque-строка формата
     * frontend: CFI/href + позиция; backend проверяет только длину).
     * Принадлежит открытому документу: закрытие EPUB очищает и прогресс.
     */
    @Column(name = "epub_location", length = 2048)
    private String epubLocation;

    public LessonEditorState(Lesson lesson, Long userId) {
        this.lesson = Objects.requireNonNull(lesson, "lesson must not be null");
        this.userId = Objects.requireNonNull(userId, "userId must not be null");
        this.expandedPdfBlockId = null;
        this.expandedBlockKind = null;
        this.expandedEpubBlockId = null;
        this.epubLocation = null;
        this.createdBy = userId;
        this.updatedBy = userId;
    }

    /**
     * Устанавливает развёрнутый PDF-блок (идемпотентно по строке: повторная
     * запись обновляет значение, новой записи не создаёт). {@code null}
     * сворачивает панель (строка остаётся, история не ведётся).
     */
    public void setExpandedPdfBlockId(String blockId, Long userId) {
        this.expandedPdfBlockId = blockId;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }

    /**
     * Устанавливает активное состояние общей панели документов.
     * Взаимоисключение видов — ответственность вызывающего сервиса
     * (см. {@link LessonEditorStateService#setExpandedDocument}).
     */
    public void setExpandedDocument(String kind, String pdfBlockId,
                                    String epubBlockId, String epubLocation, Long userId) {
        this.expandedBlockKind = kind;
        this.expandedPdfBlockId = pdfBlockId;
        this.expandedEpubBlockId = epubBlockId;
        this.epubLocation = epubLocation;
        this.updatedBy = Objects.requireNonNull(userId, "userId must not be null");
    }
}
