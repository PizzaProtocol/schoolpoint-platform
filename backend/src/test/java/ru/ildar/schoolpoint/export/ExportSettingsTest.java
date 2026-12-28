package ru.ildar.schoolpoint.export;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("ExportSettings — настройки экспорта")
class ExportSettingsTest {

    @Test
    @DisplayName("по умолчанию многострочный режим выключен")
    void multilineDisabledByDefault() {
        ExportSettings settings = new ExportSettings();
        assertThat(settings.isMultiline()).isFalse();
    }

    @Test
    @DisplayName("setMultiline(true) включает режим")
    void setMultilineTrueEnablesMode() {
        ExportSettings settings = new ExportSettings();
        settings.setMultiline(true);
        assertThat(settings.isMultiline()).isTrue();
    }

    @Test
    @DisplayName("setMultiline(false) выключает режим")
    void setMultilineFalseDisablesMode() {
        ExportSettings settings = new ExportSettings();
        settings.setMultiline(true);
        settings.setMultiline(false);
        assertThat(settings.isMultiline()).isFalse();
    }

    @Test
    @DisplayName("цепочечный вызов возвращает тот же объект")
    void setMultilineReturnsThis() {
        ExportSettings settings = new ExportSettings();
        ExportSettings result = settings.setMultiline(true);
        assertThat(result).isSameAs(settings);
    }

    @Test
    @DisplayName("цепочечный вызов setFieldWidth возвращает тот же объект")
    void setFieldWidthReturnsThis() {
        ExportSettings settings = new ExportSettings();
        ExportSettings result = settings.setFieldWidth(30);
        assertThat(result).isSameAs(settings);
    }

    @Test
    @DisplayName("по умолчанию ширина поля 40 символов")
    void defaultFieldWidthIs40() {
        ExportSettings settings = new ExportSettings();
        assertThat(settings.getFieldWidth()).isEqualTo(40);
    }

    @Test
    @DisplayName("установка ширины поля")
    void setFieldWidthChangesWidth() {
        ExportSettings settings = new ExportSettings();
        settings.setFieldWidth(30);
        assertThat(settings.getFieldWidth()).isEqualTo(30);
    }

    @Test
    @DisplayName("неположительная ширина поля выбрасывает исключение")
    void nonPositiveFieldWidthThrows() {
        ExportSettings settings = new ExportSettings();
        assertThatThrownBy(() -> settings.setFieldWidth(0))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> settings.setFieldWidth(-10))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
