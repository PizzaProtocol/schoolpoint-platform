package ru.ildar.schoolpoint.education.infrastructure.sequence;

/**
 * Источник атомарных номеров из БД-последовательности.
 */
public interface TopicSequenceRepository {

    long nextValue();
}
