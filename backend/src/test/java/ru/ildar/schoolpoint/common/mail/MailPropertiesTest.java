package ru.ildar.schoolpoint.common.mail;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles({"test", "postgres"})
@TestPropertySource(properties = {
        "app.mail.provider=smtp",
        "app.mail.from-email=test@yandex.ru",
        "app.mail.frontend-url=http://localhost:3000",
        "spring.mail.host=smtp.yandex.ru",
        "spring.mail.port=465",
        "spring.mail.username=test@yandex.ru",
        "spring.mail.password=test-mail-password-do-not-use"
})
class MailPropertiesTest {

    @Autowired
    private MailProperties mailProperties;

    @Test
    void loadsProviderFromConfig() {
        assertEquals(MailProvider.SMTP, mailProperties.provider());
    }

    @Test
    void loadsFromEmailFromConfig() {
        assertEquals("test@yandex.ru", mailProperties.fromEmail());
    }

    @Test
    void loadsFrontendUrlFromConfig() {
        assertEquals("http://localhost:3000", mailProperties.frontendUrl());
    }
}
