package ru.ildar.schoolpoint.common.util;

import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.function.Function;

@Service
public class SlugService {

    private static final Map<Character, String> CYRILLIC_TO_LATIN = Map.ofEntries(
        Map.entry('а', "a"), Map.entry('б', "b"), Map.entry('в', "v"),
        Map.entry('г', "g"), Map.entry('д', "d"), Map.entry('е', "e"),
        Map.entry('ё', "e"), Map.entry('ж', "zh"), Map.entry('з', "z"),
        Map.entry('и', "i"), Map.entry('й', "y"), Map.entry('к', "k"),
        Map.entry('л', "l"), Map.entry('м', "m"), Map.entry('н', "n"),
        Map.entry('о', "o"), Map.entry('п', "p"), Map.entry('р', "r"),
        Map.entry('с', "s"), Map.entry('т', "t"), Map.entry('у', "u"),
        Map.entry('ф', "f"), Map.entry('х', "kh"), Map.entry('ц', "ts"),
        Map.entry('ч', "ch"), Map.entry('ш', "sh"), Map.entry('щ', "shch"),
        Map.entry('ъ', ""),  Map.entry('ы', "y"), Map.entry('ь', ""),
        Map.entry('э', "e"), Map.entry('ю', "yu"), Map.entry('я', "ya")
    );

    public String generateSlug(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Name must not be blank");
        }
        String transliterated = transliterate(name.trim().toLowerCase());
        String slug = transliterated
                .replaceAll("[^a-z0-9]+", "_")
                .replaceAll("^_|_$", "")
                .replaceAll("_{2,}", "_");
        return slug.isEmpty() ? "unnamed" : slug;
    }

    public String generateUniqueSlug(String name, Function<String, Boolean> existsChecker) {
        String base = generateSlug(name);
        String candidate = base;
        int suffix = 2;
        while (existsChecker.apply(candidate)) {
            candidate = base + "-" + suffix;
            suffix++;
        }
        return candidate;
    }

    private String transliterate(String text) {
        StringBuilder result = new StringBuilder();
        for (char ch : text.toCharArray()) {
            result.append(CYRILLIC_TO_LATIN.getOrDefault(ch, String.valueOf(ch)));
        }
        return result.toString();
    }
}