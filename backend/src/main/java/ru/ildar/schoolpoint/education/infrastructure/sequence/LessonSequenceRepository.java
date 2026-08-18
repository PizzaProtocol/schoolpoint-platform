package ru.ildar.schoolpoint.education.infrastructure.sequence;

/**
 * Источник атомарных номеров из БД-последовательности {@code lesson_code_seq}.
 */
public interface LessonSequenceRepository {

    long nextValue();
}