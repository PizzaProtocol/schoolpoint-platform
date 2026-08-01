package ru.ildar.schoolpoint.education.application.service;

import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.UUID;

public interface TopicSnapshotService {
    UUID createSnapshot(Topic topic);
}
