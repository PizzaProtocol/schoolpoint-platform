package ru.ildar.schoolpoint.i18n.service;

import ru.ildar.schoolpoint.preference.enumeration.Language;

import java.util.Objects;

public final class TranslationCacheKey {

    private final String translationKey;
    private final String languageCode;

    private TranslationCacheKey(String translationKey, String languageCode) {
        this.translationKey = Objects.requireNonNull(translationKey, "translationKey");
        this.languageCode = Objects.requireNonNull(languageCode, "languageCode");
    }

    public static TranslationCacheKey of(String translationKey, Language language) {
        return new TranslationCacheKey(translationKey, language.name());
    }

    public static TranslationCacheKey of(String translationKey, String languageCode) {
        return new TranslationCacheKey(translationKey, languageCode);
    }

    public String translationKey() {
        return translationKey;
    }

    public String languageCode() {
        return languageCode;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof TranslationCacheKey that)) return false;
        return translationKey.equals(that.translationKey) && languageCode.equals(that.languageCode);
    }

    @Override
    public int hashCode() {
        return 31 * translationKey.hashCode() + languageCode.hashCode();
    }

    @Override
    public String toString() {
        return translationKey + ":" + languageCode;
    }
}