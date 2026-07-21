package ru.ildar.schoolpoint.config.logging;

import ch.qos.logback.classic.pattern.MessageConverter;
import ch.qos.logback.classic.spi.ILoggingEvent;

/**
 * Logback message converter that automatically masks sensitive data in log messages.
 *
 * Register in logback-spring.xml:
 * <pre>
 * &lt;conversionRule conversionWord="maskedMsg"
 *     converterClass="ru.ildar.schoolpoint.config.logging.MaskingMessageConverter"/&gt;
 * &lt;appender name="CONSOLE" ...&gt;
 *     &lt;encoder&gt;
 *         &lt;pattern&gt;%d{HH:mm:ss.SSS} %5level : %maskedMsg%n&lt;/pattern&gt;
 *     &lt;/encoder&gt;
 * &lt;/appender&gt;
 * </pre>
 *
 * Or use in FILE/JSON appenders by replacing %msg with %maskedMsg.
 */
public class MaskingMessageConverter extends MessageConverter {

    @Override
    public String convert(ILoggingEvent event) {
        String message = super.convert(event);
        return SensitiveDataMasker.maskAll(message);
    }
}
