package ru.ildar.schoolpoint.common.mail;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.thymeleaf.context.Context;
import org.thymeleaf.context.IContext;
import org.thymeleaf.spring6.SpringTemplateEngine;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailTemplateServiceImplTest {

    @Mock
    private SpringTemplateEngine templateEngine;

    private EmailTemplateServiceImpl service;

    private static final String NEW_EMAIL = "new@example.com";
    private static final String OLD_EMAIL = "old@example.com";
    private static final String CONFIRMATION_URL = "https://app.schoolpoint.local/email-confirmation?token=abc";
    private static final String REQUEST_TIME = "01.06.2026 14:30";
    private static final String CHANGE_DATE = "01.06.2026 15:00";

    @BeforeEach
    void setUp() {
        service = new EmailTemplateServiceImpl(templateEngine);
        lenient().when(templateEngine.process(anyString(), any(IContext.class))).thenReturn("<html>content</html>");
    }

    @Test
    void buildEmailChangeConfirmationTemplate() {
        String result = service.buildEmailChangeConfirmationTemplate(NEW_EMAIL, CONFIRMATION_URL);

        assertEquals("<html>content</html>", result);
        verify(templateEngine).process(eq("email/email-change-confirmation"), any(IContext.class));
    }

    @Test
    void buildEmailChangeConfirmationTemplateSetsVariables() {
        service.buildEmailChangeConfirmationTemplate(NEW_EMAIL, CONFIRMATION_URL);

        ArgumentCaptor<Context> captor = ArgumentCaptor.forClass(Context.class);
        verify(templateEngine).process(eq("email/email-change-confirmation"), captor.capture());

        Context context = captor.getValue();
        assertEquals(NEW_EMAIL, context.getVariable("newEmail"));
        assertEquals(CONFIRMATION_URL, context.getVariable("confirmationUrl"));
    }

    @Test
    void buildEmailChangeNotificationOldTemplate() {
        String result = service.buildEmailChangeNotificationOldTemplate(OLD_EMAIL, NEW_EMAIL, REQUEST_TIME);

        assertEquals("<html>content</html>", result);
        verify(templateEngine).process(eq("email/email-change-notification-old"), any(IContext.class));
    }

    @Test
    void buildEmailChangeNotificationOldTemplateSetsVariables() {
        service.buildEmailChangeNotificationOldTemplate(OLD_EMAIL, NEW_EMAIL, REQUEST_TIME);

        ArgumentCaptor<Context> captor = ArgumentCaptor.forClass(Context.class);
        verify(templateEngine).process(eq("email/email-change-notification-old"), captor.capture());

        Context context = captor.getValue();
        assertEquals(OLD_EMAIL, context.getVariable("currentEmail"));
        assertEquals(NEW_EMAIL, context.getVariable("newEmail"));
        assertEquals(REQUEST_TIME, context.getVariable("requestTime"));
    }

    @Test
    void buildEmailChangeSuccessOldTemplate() {
        String result = service.buildEmailChangeSuccessOldTemplate(OLD_EMAIL, NEW_EMAIL, CHANGE_DATE);

        assertEquals("<html>content</html>", result);
        verify(templateEngine).process(eq("email/email-change-success-old"), any(IContext.class));
    }

    @Test
    void buildEmailChangeSuccessOldTemplateSetsVariables() {
        service.buildEmailChangeSuccessOldTemplate(OLD_EMAIL, NEW_EMAIL, CHANGE_DATE);

        ArgumentCaptor<Context> captor = ArgumentCaptor.forClass(Context.class);
        verify(templateEngine).process(eq("email/email-change-success-old"), captor.capture());

        Context context = captor.getValue();
        assertEquals(OLD_EMAIL, context.getVariable("oldEmail"));
        assertEquals(NEW_EMAIL, context.getVariable("newEmail"));
        assertEquals(CHANGE_DATE, context.getVariable("changeDate"));
    }

    @Test
    void buildEmailChangeSuccessNewTemplate() {
        String result = service.buildEmailChangeSuccessNewTemplate(OLD_EMAIL, NEW_EMAIL, CHANGE_DATE);

        assertEquals("<html>content</html>", result);
        verify(templateEngine).process(eq("email/email-change-success-new"), any(IContext.class));
    }

    @Test
    void buildEmailChangeSuccessNewTemplateSetsVariables() {
        service.buildEmailChangeSuccessNewTemplate(OLD_EMAIL, NEW_EMAIL, CHANGE_DATE);

        ArgumentCaptor<Context> captor = ArgumentCaptor.forClass(Context.class);
        verify(templateEngine).process(eq("email/email-change-success-new"), captor.capture());

        Context context = captor.getValue();
        assertEquals(OLD_EMAIL, context.getVariable("oldEmail"));
        assertEquals(NEW_EMAIL, context.getVariable("newEmail"));
        assertEquals(CHANGE_DATE, context.getVariable("changeDate"));
    }
}
