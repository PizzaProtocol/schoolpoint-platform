package ru.ildar.schoolpoint.education.infrastructure.sequence;

/**
 * Источник атомарных номеров из БД-последовательности {@code activity_code_seq}.
 */
public interface ActivitySequenceRepository {

    long nextValue();
}
