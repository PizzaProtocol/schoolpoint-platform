package ru.ildar.schoolpoint.common.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.mail.javamail.JavaMailSenderImpl;

/**
 * Toggles the Jakarta Mail {@code mail.smtp.debug} property on the
 * auto-configured {@link JavaMailSenderImpl} bean when
 * {@code app.mail.debug=true}.
 *
 * <p>Spring Boot's {@code MailSenderAutoConfiguration} creates the
 * {@code JavaMailSenderImpl} from {@code spring.mail.properties.mail.*}
 * at startup. We hook into bean post-processing so that the runtime
 * toggle does not require editing {@code application.yml} for the
 * underlying property.
 *
 * <h2>Resolution</h2>
 * <p>The flag is read from (in order):
 * <ol>
 *     <li>{@code app.mail.debug} — operator-facing toggle</li>
 *     <li>{@code spring.mail.properties.mail.debug} — raw underlying flag,
 *         so anyone who already set it stays in control</li>
 * </ol>
 *
 * <p>When enabled, the impl's {@code mail.smtp.debug=true} is set and a
 * single INFO line is logged. When disabled, the property is left at
 * its configured value (default: unset / false).
 *
 * <p>Reason for choosing {@link BeanPostProcessor} over an
 * {@code EnvironmentPostProcessor}: the underlying property would
 * require re-binding Spring Boot's {@code MailProperties}, which can
 * race with auto-config. Toggling the impl directly is contained and
 * idempotent.
 */
@Configuration
public class MailDebugConfiguration {

    private static final Logger log = LoggerFactory.getLogger(MailDebugConfiguration.class);

    @Bean
    public static BeanPostProcessor mailDebugPostProcessor(ConfigurableEnvironment environment) {
        return new BeanPostProcessor() {
            @Override
            public Object postProcessAfterInitialization(Object bean, String beanName) throws BeansException {
                if (!(bean instanceof JavaMailSenderImpl impl)) {
                    return bean;
                }
                boolean enabled = isDebugEnabled(environment);
                if (enabled) {
                    impl.getJavaMailProperties().setProperty("mail.debug", "true");
                    impl.getJavaMailProperties().setProperty("mail.smtp.debug", "true");
                    log.info("[MAIL] SMTP Debug: ENABLED (mail.smtp.debug=true set on JavaMailSenderImpl)");
                } else {
                    log.info("[MAIL] SMTP Debug: DISABLED (set app.mail.debug=true to enable)");
                }
                return bean;
            }
        };
    }

    private static boolean isDebugEnabled(ConfigurableEnvironment environment) {
        String appFlag = environment.getProperty("app.mail.debug");
        if (appFlag != null) {
            return Boolean.parseBoolean(appFlag.trim());
        }
        String underlying = environment.getProperty("spring.mail.properties.mail.debug");
        return Boolean.parseBoolean(underlying);
    }
}
