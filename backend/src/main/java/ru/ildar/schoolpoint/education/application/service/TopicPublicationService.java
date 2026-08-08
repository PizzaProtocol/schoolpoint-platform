package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.UUID;

/**
 * Координация публикации {@link Topic}: создание снапшота и применение
 * доменного перехода {@code publish(...)}.
 * <p>
 * Изолирует техническую деталь снапшота ({@link TopicSnapshotService}) —
 * остальные сервисы вызывают только {@code publish(topic, userId)}.
 */
@Service
@RequiredArgsConstructor
public class TopicPublicationService {

    private final TopicSnapshotService topicSnapshotService;

    public void publish(Topic topic, Long userId) {
        UUID snapshotId = topicSnapshotService.createSnapshot(topic);
        topic.publish(topic.getProgramGradeSubject().getIsActive(), snapshotId, userId);
    }
}