package ru.ildar.schoolpoint.education.domain.document;

/**
 * Описание блока в реестре (extension point, RFC раздел 6).
 *
 * @param type          тип блока
 * @param schemaVersion версия схемы блока (совпадает с {@code block.version})
 * @param enabled       поддерживается ли блок в текущей версии (false = зарегистрирован, но неактивен)
 * @param publishable   допустим ли блок в опубликованном документе
 * @param meaningful    считается ли блок «содержательным» (R4: publish требует ≥1 meaningful блок)
 * @param validator     Java-валидатор (или null для disabled-блоков)
 */
public record BlockDefinition(
        BlockType type,
        int schemaVersion,
        boolean enabled,
        boolean publishable,
        boolean meaningful,
        BlockValidator validator) {

    public boolean isSupported() {
        return enabled;
    }
}