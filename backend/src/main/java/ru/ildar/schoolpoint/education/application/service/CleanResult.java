package ru.ildar.schoolpoint.education.application.service;

public record CleanResult(int pdfCleaned, int audioCleaned, int lessonCleaned) {
    public int totalCleaned() {
        return pdfCleaned + audioCleaned + lessonCleaned;
    }
}
