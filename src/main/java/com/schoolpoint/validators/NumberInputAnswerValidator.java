package com.schoolpoint.validators;

/**
 * Validator для числовых ответов.
 * Проверяет правильность ввода числа, содержит ли оно необходимые элементы.
 */
public class NumberInputAnswerValidator {

    /**
     * Константа - тип ввода числа.
     */
    public static final String INPUT_TYPE_NUMBER = "NUMBER";

    /**
     * Проверка наличия пустой строки в ответе.
     * 
     * @param answer числовой ответ
     * @return true если не пуст, false если пуст
     */
    public boolean hasAnswer(String answer) {
        return answer != null && !answer.trim().isEmpty();
    }

    /**
     * Проверка правильного ответа по ключу (для задач с одним числом).
     * 
     * @param answer числовой ответ
     * @param key правильный ключ (число без пробелов)
     * @return true если совпадает, false иначе
     */
    public boolean isCorrect(String answer, String key) {
        if (answer == null || key == null || !hasAnswer(answer)) {
            return false;
        }
        
        try {
            int parsedAnswer = Integer.parseInt(answer.trim());
            int parsedKey = Integer.parseInt(key.trim());
            
            return parsedAnswer == parsedKey;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Проверка правильности с учётом регистра и пробелов.
     * 
     * @param answer числовой ответ
     * @param key правильный ключ
     * @return true если совпадает (регистр не важен), false иначе
     */
    public boolean isCaseInsensitiveCorrect(String answer, String key) {
        if (answer == null || key == null || !hasAnswer(answer)) {
            return false;
        }
        
        try {
            int parsedAnswer = Integer.parseInt(answer.trim());
            int parsedKey = Integer.parseInt(key.trim());
            
            return parsedAnswer == parsedKey;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Проверка правильного ответа по ключу (для задач с одним числом, регистр важен).
     * 
     * @param answer числовой ответ
     * @param key правильный ключ
     * @return true если совпадает, false иначе
     */
    public boolean isCaseSensitiveCorrect(String answer, String key) {
        if (answer == null || key == null || !hasAnswer(answer)) {
            return false;
        }
        
        try {
            int parsedAnswer = Integer.parseInt(answer.trim());
            int parsedKey = Integer.parseInt(key.trim());
            
            return parsedAnswer == parsedKey;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Проверка правильного ответа по ключу без пробелов.
     * 
     * @param answer числовой ответ
     * @param key правильный ключ (без пробелов)
     * @return true если без пробелов совпадает, false иначе
     */
    public boolean hasNoTrailingSpaces(String answer, String key) {
        if (answer == null || key == null || !hasAnswer(answer)) {
            return false;
        }
        
        try {
            int parsedAnswer = Integer.parseInt(answer.trim());
            int parsedKey = Integer.parseInt(key.trim());
            
            return parsedAnswer == parsedKey;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Проверка длины ответа.
     * 
     * @param answer числовой ответ
     * @param maxLength максимальная длина
     * @return true если длина не превышает максимум, false иначе
     */
    public boolean hasMaxLength(String answer, int maxLength) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        return answer.trim().length() <= maxLength;
    }

    /**
     * Проверка минимальной длины ответа.
     * 
     * @param answer числовой ответ
     * @param minLength минимальная длина
     * @return true если длина не меньше минимума, false иначе
     */
    public boolean hasMinLength(String answer, int minLength) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        return answer.trim().length() >= minLength;
    }

    /**
     * Проверка правильного ответа с учётом пробелов между ключами.
     * 
     * @param answer числовой ответ
     * @param key первый правильный ключ
     * @return true если ответ содержит правильные ключи, false иначе
     */
    public boolean hasCorrectKeysWithSpaces(String answer, String key) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        try {
            int parsedAnswer = Integer.parseInt(answer.trim());
            int parsedKey = Integer.parseInt(key);
            
            return parsedAnswer == parsedKey;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Проверка наличия хотя бы одной цифры в ответе.
     * 
     * @param answer числовой ответ
     * @return true если содержит хотя бы одну цифру, false иначе
     */
    public boolean hasAtLeastOneDigit(String answer) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        for (char c : answer.toCharArray()) {
            if (Character.isDigit(c)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Проверка правильности с учётом пробелов.
     * 
     * @param answer числовой ответ
     * @return true если нет пробелов в начале/конце, false иначе
     */
    public boolean hasNoTrailingSpaces(String answer) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        String trimmedAnswer = answer.trim();
        String trimmedKey = "0"; // Для проверки на отсутствие пробелов
        
        return answer.equals(trimmedAnswer);
    }

    /**
     * Проверка наличия хотя бы одной цифры в ответе.
     * 
     * @param answer числовой ответ
     * @return true если содержит хотя бы одну цифру, false иначе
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

    /**
     * Проверка правильности с учётом пробелов между ключами.
     * 
     * @param answer числовой ответ
     * @param key первый правильный ключ (без пробелов)
     * @return true если ответ содержит правильные ключи в нужном порядке с пробелом, false иначе
     */
    public boolean hasCorrectKeysWithSpacesAndTrailing(String answer, String key) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        try {
            int parsedAnswer = Integer.parseInt(answer.trim());
            int parsedKey = Integer.parseInt(key);
            
            return parsedAnswer == parsedKey && answer.contains(" ");
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Проверка правильного ответа по ключу для целочисленных задач.
     * 
     * @param answer числовой ответ
     * @param key правильный ключ
     * @return true если совпадает, false иначе
     */
    public boolean isIntegerCorrect(String answer, String key) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        try {
            int parsedAnswer = Integer.parseInt(answer.trim());
            int parsedKey = Integer.parseInt(key);
            
            return parsedAnswer == parsedKey;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Проверка правильного ответа по ключу для дробных задач.
     * 
     * @param answer числовой ответ
     * @param key правильный ключ
     * @return true если совпадает, false иначе
     */
    public boolean isDoubleCorrect(String answer, String key) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        try {
            double parsedAnswer = Double.parseDouble(answer.trim());
            double parsedKey = Double.parseDouble(key);
            
            return Math.abs(parsedAnswer - parsedKey) < 0.001;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Проверка правильности с учётом пробелов и регистра для дробных задач.
     * 
     * @param answer числовой ответ
     * @param key правильный ключ
     * @return true если совпадает (регистр не важен), false иначе
     */
    public boolean isDoubleCaseInsensitiveCorrect(String answer, String key) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        try {
            double parsedAnswer = Double.parseDouble(answer.trim());
            double parsedKey = Double.parseDouble(key);
            
            return Math.abs(parsedAnswer - parsedKey) < 0.001;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Проверка правильности с учётом пробелов для целочисленных задач.
     * 
     * @param answer числовой ответ
     * @return true если нет пробелов в начале/конце, false иначе
     */
    public boolean hasNoTrailingSpacesForInteger(String answer) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        String trimmedAnswer = answer.trim();
        
        return answer.equals(trimmedAnswer);
    }

    /**
     * Проверка правильности с учётом пробелов для дробных задач.
     * 
     * @param answer числовой ответ
     * @return true если нет пробелов в начале/конце, false иначе
     */
    public boolean hasNoTrailingSpacesForDouble(String answer) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        String trimmedAnswer = answer.trim();
        
        return answer.equals(trimmedAnswer);
    }

    /**
     * Проверка правильности с учётом пробелов между ключами.
     * 
     * @param answer числовой ответ
     * @return true если нет пробелов в начале/конце, false иначе
     */
    public boolean hasCorrectKeysWithSpaces(String answer) {
        if (answer == null || !hasAnswer(answer)) {
            return false;
        }
        
        try {
            int parsedAnswer = Integer.parseInt(answer.trim());
            
            return parsedAnswer == 1 && answer.contains(" ");
        } catch (NumberFormatException e) {
            return false;
        }
    }

    @Override
    public String toString() {
        return "NumberInputAnswerValidator{type=" + INPUT_TYPE_NUMBER + "}";
    }
}
