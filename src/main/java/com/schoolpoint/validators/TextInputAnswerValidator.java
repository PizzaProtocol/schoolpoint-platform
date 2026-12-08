package com.schoolpoint.validators;

/**
 * Validator для текстовых ответов.
 * Проверяет правильность ввода текста, содержит ли оно необходимые элементы.
 */
public class TextInputAnswerValidator {

    /**
     * Константа - тип ввода текста.
     */
    public static final String INPUT_TYPE_TEXT = "TEXT";

    /**
     * Проверка наличия пустой строки в ответе.
     * 
     * @param answer текстовый ответ
     * @return true если ответ не пуст, false если пуст
     */
    public boolean hasAnswer(String answer) {
        return answer != null && !answer.trim().isEmpty();
    }

    /**
     * Проверка наличия хотя бы одной буквы в ответе.
     * 
     * @param answer текстовый ответ
     * @return true если содержит хотя бы одну букву, false иначе
     */
    public boolean hasLetter(String answer) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        for (char c : answer.toCharArray()) {
            if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')) {
                return true;
            }
        }
        return false;
    }

    /**
     * Проверка правильного ответа по ключу.
     * 
     * @param answer текстовый ответ
     * @param key правильный ключ (подпись)
     * @return true если совпадает, false иначе
     */
    public boolean isCorrect(String answer, String key) {
        if (answer == null || key == null) {
            return false;
        }
        
        return answer.trim().equals(key);
    }

    /**
     * Проверка правильности ответа с учетом регистра и лишних пробелов.
     * 
     * @param answer текстовый ответ
     * @param key правильный ключ
     * @return true если совпадает (регистр не важен), false иначе
     */
    public boolean isCaseInsensitiveCorrect(String answer, String key) {
        if (answer == null || key == null) {
            return false;
        }
        
        String lowerAnswer = answer.trim().toLowerCase();
        String lowerKey = key.toLowerCase();
        
        return lowerAnswer.equals(lowerKey);
    }

    /**
     * Проверка правильности ответа с учетом регистра.
     * 
     * @param answer текстовый ответ
     * @param key правильный ключ
     * @return true если совпадает (регистр важен), false иначе
     */
    public boolean isCaseSensitiveCorrect(String answer, String key) {
        if (answer == null || key == null) {
            return false;
        }
        
        return answer.trim().equals(key);
    }

    /**
     * Проверка правильного ответа с учётом пробелов в начале/конце.
     * 
     * @param answer текстовый ответ
     * @param key правильный ключ (без пробелов)
     * @return true если без пробелов совпадает, false иначе
     */
    public boolean hasNoTrailingSpaces(String answer, String key) {
        if (answer == null || key == null) {
            return false;
        }
        
        String trimmedAnswer = answer.trim();
        String trimmedKey = key.trim();
        
        return trimmedAnswer.equals(trimmedKey);
    }

    /**
     * Проверка длины ответа.
     * 
     * @param answer текстовый ответ
     * @param maxLength максимальная длина
     * @return true если длина не превышает максимум, false иначе
     */
    public boolean hasMaxLength(String answer, int maxLength) {
        if (answer == null) {
            return false;
        }
        
        return answer.length() <= maxLength;
    }

    /**
     * Проверка длины ответа.
     * 
     * @param answer текстовый ответ
     * @param minLength минимальная длина
     * @return true если длина не меньше минимума, false иначе
     */
    public boolean hasMinLength(String answer, int minLength) {
        if (answer == null) {
            return false;
        }
        
        return answer.length() >= minLength;
    }

    /**
     * Проверка правильности с учётом пробелов между ключами.
     * 
     * @param answer текстовый ответ
     * @param key правильный ключ (без пробелов)
     * @return true если ответ содержит правильные ключи в нужном порядке, false иначе
     */
    public boolean hasCorrectKeysWithSpaces(String answer, String key) {
        if (answer == null || key == null || !hasAnswer(answer)) {
            return false;
        }
        
        // Если ответ содержит только правильные слова без пробелов
        return answer.equals(key);
    }

    /**
     * Проверка наличия ключа.
     * 
     * @param answer текстовый ответ
     * @param key правильный ключ (подпись)
     * @return true если ключ есть в ответе, false иначе
     */
    public boolean hasKey(String answer, String key) {
        if (answer == null || key == null) {
            return false;
        }
        
        // Ищем ключ как подстроку в ответе (не чувствительно к регистру и пробелам)
        String lowerAnswer = answer.toLowerCase().replace(" ", "");
        String lowerKey = key.toLowerCase();
        
        return lowerAnswer.contains(lowerKey);
    }

    /**
     * Проверка наличия хотя бы одной буквы в ответе.
     * 
     * @param answer текстовый ответ
     * @return true если содержит букву, false иначе
     */
    public boolean hasAtLeastOneLetter(String answer) {
        return hasLetter(answer);
    }

    /**
     * Проверка правильности ответа с учётом пробелов между ключами.
     * 
     * @param answer текстовый ответ
     * @param key правильный ключ (без пробелов)
     * @return true если ответ содержит правильные ключи в нужном порядке с пробелом, false иначе
     */
    public boolean hasCorrectKeysWithSpacesAndTrailing(String answer, String key) {
        if (answer == null || key == null) {
            return false;
        }
        
        // Если ответ содержит правильные слова с пробелом между ними
        return answer.equals(" " + key);
    }

    /**
     * Проверка правильности ответа в формате ключ-ключ.
     * 
     * @param answer текстовый ответ
     * @param key1 первый правильный ключ (подпись)
     * @param key2 второй правильный ключ (подпись)
     * @return true если ответ содержит оба ключа, false иначе
     */
    public boolean hasBothKeys(String answer, String key1, String key2) {
        if (answer == null || key1 == null || key2 == null) {
            return false;
        }
        
        return hasKey(answer, key1) && hasKey(answer, key2);
    }

    /**
     * Проверка правильности с учётом пробелов.
     * 
     * @param answer текстовый ответ
     * @return true если нет пробелов в начале/конце, false иначе
     */
    public boolean hasNoTrailingSpaces(String answer) {
        String trimmedAnswer = answer.trim();
        
        return answer.equals(trimmedAnswer);
    }

    /**
     * Проверка наличия хотя бы одной буквы в ответе.
     * 
     * @param answer текстовый ответ
     * @return true если содержит хотя бы одну букву, false иначе
     */
    public boolean hasAtLeastOneCharacter(String answer) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        for (char c : answer.toCharArray()) {
            if (!Character.isWhitespace(c)) {
                return true;
            }
        }
        return false;
    }

    @Override
    public String toString() {
        return "TextInputAnswerValidator{type=" + INPUT_TYPE_TEXT + "}";
    }
}
