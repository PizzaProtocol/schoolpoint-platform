package ru.ildar.schoolpoint.education.application.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.UUID;

@Component
public class UuidTopicSnapshotService implements TopicSnapshotService {
    @Override
    public UUID createSnapshot(Topic topic) {
        return UUID.randomUUID();
    }
}
