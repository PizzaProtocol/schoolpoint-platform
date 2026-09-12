package ru.ildar.schoolpoint.config.logging;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.IThrowableProxy;
import ch.qos.logback.classic.spi.StackTraceElementProxy;
import ch.qos.logback.core.LayoutBase;
import org.slf4j.Marker;
import org.slf4j.event.KeyValuePair;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Pattern;

public class ConsoleLayout extends LayoutBase<ILoggingEvent> {

    private static final DateTimeFormatter TIME_FORMATTER =
        DateTimeFormatter.ofPattern("HH:mm:ss.SSS").withZone(ZoneId.systemDefault());
    private static final Set<String> SCHOOLPOINT_PACKAGES = Set.of("ru.ildar.schoolpoint");
    private static final Set<String> HIDDEN_PACKAGES = Set.of(
        "org.springframework", "java.base", "jdk.internal", "sun.reflect", "sun.",
        "proxy", "jdk.proxy", "java.lang.reflect", "java.lang.Thread", "org.apache",
        "org.hibernate", "net.sf", "com.sun", "ch.qos", "com.zaxxer", "jakarta.servlet",
        "org.glassfish", "org.jboss", "io.undertow", "org.eclipse", "org.thymeleaf",
        "net.bytebuddy", "org.aopalliance", "org.aspectj",
        "org.springframework.cglib", "org.springframework.aop"
    );
    private static final Set<String> HIDDEN_CLASS_NAMES = Set.of(
        "RequestLoggingFilter", "RequestContextEnricher", "CorrelationIdFilter",
        "JwtAuthenticationFilter", "RateLimitingFilter", "TranslationRequestCacheFilter"
    );
    private static final Pattern CGLIB_PATTERN =
        Pattern.compile("\\$\\$(EnhancerBySpringCGLIB|SpringCGLIB)\\$\\$\\w+");
    private static final Pattern HIKARI_PATTERN =
        Pattern.compile("\\$\\$HikariProxy\\$\\$\\d+");

    private static final String SEPARATOR =
        " \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500";
    private static final int MAX_FRAMES = 5;

    // ── Main entry ───────────────────────────────────────────────

    @Override
    public String doLayout(ILoggingEvent event) {
        StringBuilder sb = new StringBuilder(256);
        Level level = event.getLevel();
        String maskedMessage = SensitiveDataMasker.maskAll(event.getFormattedMessage());
        String simpleName = simpleLoggerName(event.getLoggerName());
        boolean isApi = hasMarker(event, LogMarkers.API);
        boolean isSlow = hasMarker(event, LogMarkers.SLOW);
        boolean hasThrowable = event.getThrowableProxy() != null;

        if (isApi) {
            if (isSlow || level == Level.ERROR || level == Level.WARN) {
                formatHttpResult(sb, event, maskedMessage);
            } else {
                formatHttpCompact(sb, event, maskedMessage);
            }
        } else if (level == Level.ERROR || (level == Level.WARN && hasThrowable)) {
            formatException(sb, event, level, simpleName, maskedMessage);
        } else if (isSlow) {
            formatSlow(sb, event, simpleName, maskedMessage);
        } else {
            formatStandard(sb, event, level, simpleName, maskedMessage);
        }

        sb.append('\n');
        return sb.toString();
    }

    // ── Format: Standard single-line ──────────────────────────────

    private void formatStandard(StringBuilder sb, ILoggingEvent event, Level level,
                                String loggerName, String message) {
        appendTime(sb, event);
        appendLevelCompact(sb, level, event);
        appendLogger(sb, loggerName);
        sb.append(' ').append(message);
        appendKeyValues(sb, event, false);
        appendMdcCompact(sb, event);
    }

    // ── Format: HTTP compact single-line ─────────────────────────

    private void formatHttpCompact(StringBuilder sb, ILoggingEvent event, String message) {
        long duration = extractDuration(event);
        int status = extractStatus(event);
        String mdcRid = extractMdc(event, "requestId");

        appendTime(sb, event);
        sb.append(LogAnsi.BRIGHT_BLUE).append(" \uD83C\uDF10 ").append(LogAnsi.RESET);
        sb.append(LogAnsi.BRIGHT_WHITE).append(message).append(LogAnsi.RESET);
        if (status > 0) {
            sb.append("  ").append(LogAnsi.colorize(statusText(status), statusColor(status)));
        }
        if (duration >= 0) {
            sb.append("  ").append(LogAnsi.colorize(duration + "ms", durationColor(duration)));
        }
        if (mdcRid != null) {
            sb.append("  ").append(LogAnsi.colorize("RID:" + mdcRid, LogAnsi.PURPLE));
        }
    }

    // ── Format: HTTP multi-line result ───────────────────────────

    private void formatHttpResult(StringBuilder sb, ILoggingEvent event, String message) {
        long duration = extractDuration(event);
        int status = extractStatus(event);
        boolean isSlow = hasMarker(event, LogMarkers.SLOW);

        if (isSlow) {
            appendTime(sb, event);
            sb.append('\n');
            sb.append(LogAnsi.YELLOW).append(" \uD83D\uDC22 SLOW REQUEST").append(LogAnsi.RESET).append('\n');
        } else {
            appendTime(sb, event);
            sb.append('\n');
            sb.append(LogAnsi.BRIGHT_RED).append(" \u2716 HTTP Result").append(LogAnsi.RESET).append('\n');
        }
        if (status > 0) {
            sb.append(LogAnsi.colorize(statusText(status), statusColor(status))).append('\n');
        }
        if (duration >= 0) {
            sb.append(LogAnsi.colorize(duration + " ms", durationColor(duration))).append('\n');
        }
        if (event.getThrowableProxy() != null) {
            sb.append('\n');
            appendStackTrace(sb, event.getThrowableProxy(), event);
        }
    }

    // ── Format: Slow operation (service / query) ─────────────────

    private void formatSlow(StringBuilder sb, ILoggingEvent event, String loggerName, String message) {
        long duration = extractDuration(event);
        String operation = extractKeyValue(event, "operation");
        String repository = extractKeyValue(event, "repository");

        String type;
        String detail;

        if (repository != null) {
            type = "SLOW QUERY";
            detail = repository;
        } else if (operation != null) {
            type = "SLOW SERVICE";
            detail = operation;
        } else {
            type = "SLOW";
            detail = message;
        }

        appendTime(sb, event);
        sb.append('\n');
        sb.append(LogAnsi.YELLOW).append(" \uD83D\uDC22 ").append(type).append(LogAnsi.RESET).append('\n');
        sb.append(LogAnsi.BRIGHT_WHITE).append(detail).append(LogAnsi.RESET).append('\n');
        if (duration >= 0) {
            sb.append(LogAnsi.colorize(duration + " ms", durationColor(duration))).append('\n');
        }
        appendTableContext(sb, event);
        if (event.getThrowableProxy() != null) {
            sb.append('\n');
            appendStackTrace(sb, event.getThrowableProxy(), event);
        }
    }

    // ── Format: Exception (ERROR or WARN+throwable) ──────────────

    private void formatException(StringBuilder sb, ILoggingEvent event, Level level,
                                 String loggerName, String message) {
        String eventCode = extractEventCode(event);

        appendTime(sb, event);
        sb.append('\n');
        sb.append(levelColor(level)).append(" ").append(levelIcon(level))
          .append(" ").append(level).append(LogAnsi.RESET);
        if (eventCode != null) {
            sb.append("  ").append(LogAnsi.PURPLE).append(eventCode).append(LogAnsi.RESET);
        }
        sb.append('\n');
        sb.append(LogAnsi.BRIGHT_WHITE).append(loggerName).append(LogAnsi.RESET).append('\n');

        IThrowableProxy throwable = event.getThrowableProxy();

        if (throwable != null) {
            String primaryMessage = deepestMessage(throwable);
            if (primaryMessage != null && !primaryMessage.isBlank()) {
                sb.append(LogAnsi.BOLD).append(primaryMessage).append(LogAnsi.RESET).append('\n');
            }
            sb.append(LogAnsi.GRAY).append(simpleLoggerName(throwable.getClassName()))
              .append(LogAnsi.RESET).append('\n');

            sb.append(LogAnsi.GRAY).append(SEPARATOR).append(LogAnsi.RESET).append('\n');
            appendTableContext(sb, event);

            sb.append('\n');
            appendStackTrace(sb, throwable, event);

            try {
                String suggestion = EventRegistry.suggestionForThrowable(throwable);
                if (suggestion != null) {
                    sb.append(LogAnsi.GRAY).append(SEPARATOR).append(LogAnsi.RESET).append('\n');
                    sb.append(LogAnsi.BRIGHT_GREEN).append("Suggestion").append(LogAnsi.RESET).append('\n');
                    sb.append("  ").append(suggestion).append('\n');
                }
            } catch (Throwable ignored) {
                // Fail-safe: сбой формирования подсказки не должен прерывать логирование реального исключения
            }
        } else {
            sb.append(message).append('\n');
            sb.append(LogAnsi.GRAY).append(SEPARATOR).append(LogAnsi.RESET).append('\n');
            appendTableContext(sb, event);
        }
    }

    // ── Stack trace: root cause + limited app stack ──────────────

    private void appendStackTrace(StringBuilder sb, IThrowableProxy throwable, ILoggingEvent event) {
        Set<IThrowableProxy> visited = new HashSet<>();
        IThrowableProxy current = throwable;

        while (current != null && visited.add(current)) {
            List<StackTraceElement> frames = filterFrames(current);
            List<StackTraceElement> schoolPointFrames = filterSchoolPointFrames(current);

            if (!schoolPointFrames.isEmpty()) {
                if (current != throwable) {
                    sb.append(LogAnsi.YELLOW).append("Caused by: ")
                      .append(simpleLoggerName(current.getClassName())).append(LogAnsi.RESET).append('\n');
                }

                StackTraceElement root = schoolPointFrames.get(0);
                if (current == throwable) {
                    sb.append(LogAnsi.GRAY).append("  Root Cause").append(LogAnsi.RESET).append('\n');
                }
                sb.append(LogAnsi.BRIGHT_CYAN).append("  \u25B6 ").append(root.getMethodName())
                  .append("()").append(LogAnsi.RESET).append('\n');
                sb.append(LogAnsi.GRAY).append("    ").append(simpleLoggerName(root.getClassName()))
                  .append(LogAnsi.RESET);
                sb.append(LogAnsi.GRAY).append("  \uD83D\uDCCD ").append(formatSource(root))
                  .append(LogAnsi.RESET).append('\n');

                int appFrameCount = frames.size();
                int appHidden = appFrameCount > 1 + MAX_FRAMES ? appFrameCount - 1 - MAX_FRAMES : 0;

                int stackStart = 1;
                if (appFrameCount <= 1) {
                    sb.append('\n');
                    sb.append(LogAnsi.GRAY).append("Application Stack").append(LogAnsi.RESET).append('\n');
                }
                for (int i = stackStart; i < Math.min(appFrameCount, MAX_FRAMES + stackStart); i++) {
                    if (i == stackStart) {
                        sb.append('\n');
                        sb.append(LogAnsi.GRAY).append("Application Stack").append(LogAnsi.RESET).append('\n');
                    }
                    StackTraceElement ste = frames.get(i);
                    sb.append("    ").append(ste.getClassName()).append(".")
                      .append(ste.getMethodName()).append("()");
                    sb.append(LogAnsi.GRAY).append("  (").append(formatSource(ste)).append(")")
                      .append(LogAnsi.RESET).append('\n');
                }

                if (appHidden > 0) {
                    sb.append(LogAnsi.GRAY).append("  ... +").append(appHidden)
                      .append(" application frames").append(LogAnsi.RESET).append('\n');
                }
                int totalFramework = countHiddenFrames(current);
                if (totalFramework > 0) {
                    sb.append(LogAnsi.GRAY).append("  ... +").append(totalFramework)
                      .append(" framework frames hidden").append(LogAnsi.RESET).append('\n');
                }
            } else {
                int hidden = countHiddenFrames(current);
                if (hidden > 0) {
                    sb.append(LogAnsi.GRAY).append("  ... all ").append(hidden)
                      .append(" frames hidden").append(LogAnsi.RESET).append('\n');
                } else {
                    sb.append("  (no stack trace)\n");
                }
            }

            current = current.getCause();
        }
    }

    private static boolean isGeneratedOrProxy(StackTraceElement ste) {
        String fn = ste.getFileName();
        return fn == null || fn.equals("<generated>") || fn.contains("$Proxy$")
            || ste.getClassName().contains("$Proxy$") || ste.getClassName().contains("$$");
    }

    private List<StackTraceElement> filterFrames(IThrowableProxy proxy) {
        StackTraceElementProxy[] elements = proxy.getStackTraceElementProxyArray();
        if (elements == null) return List.of();
        List<StackTraceElement> result = new ArrayList<>();
        for (StackTraceElementProxy ep : elements) {
            StackTraceElement raw = ep.getStackTraceElement();
            if (isGeneratedOrProxy(raw)) continue;
            String cn = cleanClassName(raw.getClassName());
            String effective = cn != null ? cn : raw.getClassName();
            if (isSchoolPointClass(effective) && !isHiddenClassName(effective)) {
                result.add(new StackTraceElement(
                    effective, raw.getMethodName(), raw.getFileName(), raw.getLineNumber()));
            }
        }
        for (StackTraceElementProxy ep : elements) {
            StackTraceElement raw = ep.getStackTraceElement();
            if (isGeneratedOrProxy(raw)) continue;
            String cn = cleanClassName(raw.getClassName());
            String effective = cn != null ? cn : raw.getClassName();
            if (!isSchoolPointClass(effective) && !isHiddenPackage(effective)) {
                result.add(new StackTraceElement(
                    effective, raw.getMethodName(), raw.getFileName(), raw.getLineNumber()));
            }
        }
        return deduplicateFrames(result);
    }

    private List<StackTraceElement> filterSchoolPointFrames(IThrowableProxy proxy) {
        StackTraceElementProxy[] elements = proxy.getStackTraceElementProxyArray();
        if (elements == null) return List.of();
        List<StackTraceElement> result = new ArrayList<>();
        for (StackTraceElementProxy ep : elements) {
            StackTraceElement raw = ep.getStackTraceElement();
            if (isGeneratedOrProxy(raw)) continue;
            String cn = cleanClassName(raw.getClassName());
            String effective = cn != null ? cn : raw.getClassName();
            if (isSchoolPointClass(effective) && !isHiddenClassName(effective)) {
                result.add(new StackTraceElement(
                    effective, raw.getMethodName(), raw.getFileName(), raw.getLineNumber()));
            }
        }
        return deduplicateFrames(result);
    }

    private static List<StackTraceElement> deduplicateFrames(List<StackTraceElement> frames) {
        if (frames.size() <= 1) return frames;
        List<StackTraceElement> result = new ArrayList<>();
        result.add(frames.get(0));
        for (int i = 1; i < frames.size(); i++) {
            StackTraceElement prev = frames.get(i - 1);
            StackTraceElement cur = frames.get(i);
            if (!prev.getClassName().equals(cur.getClassName())
                || !prev.getMethodName().equals(cur.getMethodName())) {
                result.add(cur);
            }
        }
        return result;
    }

    private int countHiddenFrames(IThrowableProxy proxy) {
        StackTraceElementProxy[] elements = proxy.getStackTraceElementProxyArray();
        if (elements == null) return 0;
        int count = 0;
        for (StackTraceElementProxy ep : elements) {
            String rawClass = ep.getStackTraceElement().getClassName();
            String cn = cleanClassName(rawClass);
            String effective = cn != null ? cn : rawClass;
            if (isHiddenPackage(effective) || isHiddenClassName(effective)) {
                count++;
            }
        }
        return count;
    }

    // ── Classification helpers ───────────────────────────────────

    private static boolean isSchoolPointClass(String className) {
        return SCHOOLPOINT_PACKAGES.stream().anyMatch(className::startsWith);
    }

    private static boolean isHiddenPackage(String className) {
        return HIDDEN_PACKAGES.stream().anyMatch(className::startsWith);
    }

    private static boolean isHiddenClassName(String className) {
        String simple = simpleLoggerName(className);
        return HIDDEN_CLASS_NAMES.contains(simple);
    }

    private static String cleanClassName(String className) {
        if (className == null) return null;
        String cleaned = CGLIB_PATTERN.matcher(className).replaceAll("");
        cleaned = HIKARI_PATTERN.matcher(cleaned).replaceAll("");
        return cleaned;
    }

    private static String formatSource(StackTraceElement ste) {
        if (ste.getFileName() != null && ste.getLineNumber() >= 0) {
            return ste.getFileName() + ":" + ste.getLineNumber();
        } else if (ste.getFileName() != null) {
            return ste.getFileName();
        }
        return "(unknown source)";
    }

    // ── Deepest message walker ───────────────────────────────────

    private static String deepestMessage(IThrowableProxy throwable) {
        String msg = throwable.getMessage();
        IThrowableProxy walker = throwable;
        while (walker.getCause() != null) {
            walker = walker.getCause();
            if (walker.getMessage() != null && !walker.getMessage().isBlank()) {
                msg = walker.getMessage();
            }
        }
        return msg;
    }

    // ── Suggestion lookup ────────────────────────────────────────

    // ── Structured context table ─────────────────────────────────

    private void appendTableContext(StringBuilder sb, ILoggingEvent event) {
        String labelColor = LogAnsi.BRIGHT_WHITE;
        String valueColor = LogAnsi.RESET;

        Map<String, String> mdc = event.getMDCPropertyMap();
        if (mdc == null) mdc = Map.of();

        Map<String, String> rows = new LinkedHashMap<>();

        String method = mdc.get("method");
        String uri = mdc.get("uri");
        if (method != null && !method.isBlank()) rows.put("Method", method);
        if (uri != null && !uri.isBlank()) rows.put("Endpoint", uri);

        String rid = mdc.get("requestId");
        if (rid != null && !rid.isBlank()) rows.put("RID", rid);
        String cid = mdc.get("correlationId");
        if (cid != null && !cid.isBlank()) rows.put("CID", cid);
        String uid = mdc.get("userId");
        if (uid != null && !uid.isBlank()) rows.put("User", uid);
        String uname = mdc.get("username");
        if (uname != null && !uname.isBlank()) {
            rows.merge("User", uname, (a, b) -> a + " (" + b + ")");
        }
        String ip = mdc.get("ip");
        if (ip != null && !ip.isBlank()) rows.put("IP", ip);

        String thread = event.getThreadName();
        if (thread != null && !thread.isBlank()) rows.put("Thread", thread);

        if (rows.isEmpty()) return;

        int labelWidth = rows.keySet().stream().mapToInt(String::length).max().orElse(8) + 2;
        for (Map.Entry<String, String> row : rows.entrySet()) {
            String padded = String.format("%-" + labelWidth + "s", row.getKey() + ":");
            sb.append("  ").append(labelColor).append(padded).append(LogAnsi.RESET);
            sb.append(valueColor).append(row.getValue()).append(LogAnsi.RESET).append('\n');
        }
    }

    // ── Level icons and colors ───────────────────────────────────

    private static String levelIcon(Level level) {
        if (level == Level.ERROR) return "\u2716";
        if (level == Level.WARN) return "\u26A0";
        if (level == Level.INFO) return "\u2139";
        if (level == Level.DEBUG) return "\u25B6";
        if (level == Level.TRACE) return "\u00B7";
        return " ";
    }

    private static String levelColor(Level level) {
        if (level == Level.ERROR) return LogAnsi.BRIGHT_RED;
        if (level == Level.WARN) return LogAnsi.YELLOW;
        if (level == Level.INFO) return LogAnsi.BRIGHT_GREEN;
        if (level == Level.DEBUG) return LogAnsi.CYAN;
        if (level == Level.TRACE) return LogAnsi.GRAY;
        return LogAnsi.RESET;
    }

    private static String durationColor(long ms) {
        if (ms > 1000) return LogAnsi.BRIGHT_RED;
        if (ms > 300) return LogAnsi.YELLOW;
        return LogAnsi.GRAY;
    }

    // ── Helpers: append formatted sections ───────────────────────

    private void appendTime(StringBuilder sb, ILoggingEvent event) {
        String time = TIME_FORMATTER.format(Instant.ofEpochMilli(event.getTimeStamp()));
        sb.append(LogAnsi.GRAY).append(time).append(LogAnsi.RESET);
    }

    private void appendLevelCompact(StringBuilder sb, Level level, ILoggingEvent event) {
        String icon = levelIcon(level);
        String color = levelColor(level);
        String padded = String.format(" %s %-5s", icon, level);
        String eventCode = extractEventCode(event);
        if (eventCode != null) {
            padded = String.format(" %s %-5s %s", icon, level, eventCode);
        }
        sb.append(' ').append(color).append(padded).append(LogAnsi.RESET);
    }

    private void appendLogger(StringBuilder sb, String loggerName) {
        sb.append(' ').append(LogAnsi.BRIGHT_WHITE).append(loggerName).append(LogAnsi.RESET);
    }

    private void appendMdcCompact(StringBuilder sb, ILoggingEvent event) {
        Map<String, String> mdc = event.getMDCPropertyMap();
        if (mdc == null || mdc.isEmpty()) return;
        List<String> parts = new ArrayList<>();
        addMdcIf(parts, mdc, "requestId", "RID");
        addMdcIf(parts, mdc, "correlationId", "CID");
        addMdcIf(parts, mdc, "userId", "UID");
        addMdcIf(parts, mdc, "ip", "IP");
        if (!parts.isEmpty()) {
            sb.append("  ").append(LogAnsi.PURPLE);
            sb.append(String.join(" ", parts));
            sb.append(LogAnsi.RESET);
        }
    }

    private static void addMdcIf(List<String> parts, Map<String, String> mdc,
                                  String key, String label) {
        String val = mdc.get(key);
        if (val != null && !val.isBlank()) {
            parts.add(label + ":" + val);
        }
    }

    private void appendKeyValues(StringBuilder sb, ILoggingEvent event, boolean block) {
        List<KeyValuePair> kvps = event.getKeyValuePairs();
        if (kvps == null || kvps.isEmpty()) return;
        Set<String> knownMdcKeys = Set.of("status", "durationMs", "requestId",
            "repository", "method", "operation", "thresholdMs", "scheduler");
        if (block) {
            for (KeyValuePair kvp : kvps) {
                if (knownMdcKeys.contains(kvp.key)) continue;
                if ("event".equals(kvp.key)) continue;
                sb.append(LogAnsi.CYAN).append(capitalize(kvp.key))
                  .append(": ").append(kvp.value).append(LogAnsi.RESET).append('\n');
            }
        } else {
            List<String> parts = new ArrayList<>();
            for (KeyValuePair kvp : kvps) {
                if (knownMdcKeys.contains(kvp.key)) continue;
                if ("event".equals(kvp.key)) {
                    parts.add(kvp.value.toString());
                    continue;
                }
                parts.add(capitalize(kvp.key) + "=" + kvp.value);
            }
            if (!parts.isEmpty()) {
                sb.append("  ").append(LogAnsi.CYAN);
                sb.append(String.join(" ", parts));
                sb.append(LogAnsi.RESET);
            }
        }
    }

    // ── Extractors ──────────────────────────────────────────────

    private static long extractDuration(ILoggingEvent event) {
        String val = extractKeyValue(event, "durationMs");
        if (val != null) {
            try { return Long.parseLong(val); } catch (NumberFormatException ignored) {}
        }
        return -1;
    }

    private static int extractStatus(ILoggingEvent event) {
        String val = extractKeyValue(event, "status");
        if (val != null) {
            try { return Integer.parseInt(val); } catch (NumberFormatException ignored) {}
        }
        return 0;
    }

    private static String extractKeyValue(ILoggingEvent event, String key) {
        List<KeyValuePair> kvps = event.getKeyValuePairs();
        if (kvps == null) return null;
        for (KeyValuePair kvp : kvps) {
            if (kvp.key.equals(key)) {
                return kvp.value == null ? null : kvp.value.toString();
            }
        }
        return null;
    }

    private static String extractEventCode(ILoggingEvent event) {
        return extractKeyValue(event, "event");
    }

    private static String extractMdc(ILoggingEvent event, String key) {
        Map<String, String> mdc = event.getMDCPropertyMap();
        if (mdc == null) return null;
        return mdc.get(key);
    }

    // ── General helpers ─────────────────────────────────────────

    private static boolean hasMarker(ILoggingEvent event, Marker marker) {
        Marker eventMarker = event.getMarker();
        if (eventMarker == null) return false;
        return eventMarker.contains(marker);
    }

    private static String simpleLoggerName(String fullName) {
        if (fullName == null || fullName.isEmpty()) return "ROOT";
        int lastDot = fullName.lastIndexOf('.');
        if (lastDot < 0) return fullName;
        return fullName.substring(lastDot + 1);
    }

    private static String statusText(int status) {
        if (status <= 0) return "";
        try {
            return org.springframework.http.HttpStatus.valueOf(status).getReasonPhrase();
        } catch (IllegalArgumentException e) {
            return String.valueOf(status);
        }
    }

    private static String statusColor(int status) {
        if (status >= 500) return LogAnsi.BRIGHT_RED;
        if (status >= 400) return LogAnsi.YELLOW;
        if (status >= 300) return LogAnsi.CYAN;
        return LogAnsi.BRIGHT_GREEN;
    }

    private static String capitalize(String key) {
        if (key == null || key.isEmpty()) return key;
        if (key.length() == 1) return key.toUpperCase(Locale.ROOT);
        char first = Character.toUpperCase(key.charAt(0));
        String rest = key.substring(1);
        StringBuilder result = new StringBuilder(rest.length());
        boolean nextUpper = false;
        for (int i = 0; i < rest.length(); i++) {
            char c = rest.charAt(i);
            if (c == '_' || c == '-') {
                nextUpper = true;
                continue;
            }
            if (nextUpper) {
                result.append(Character.toUpperCase(c));
                nextUpper = false;
            } else {
                result.append(c);
            }
        }
        return first + result.toString();
    }
}
