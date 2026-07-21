-- =============================================================================
-- V23: Add Russian translations for permissions, roles, and categories
-- =============================================================================
-- This migration fills all missing Russian translations and adds
-- translation keys for permission categories.
-- =============================================================================

-- =============================================================================
-- Permission Category translations (EN)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at) VALUES
    ('permission.category.users', 'EN', 'Users', NOW(), NOW()),
    ('permission.category.security', 'EN', 'Security', NOW(), NOW()),
    ('permission.category.audit', 'EN', 'Audit', NOW(), NOW()),
    ('permission.category.settings', 'EN', 'Settings', NOW(), NOW()),
    ('permission.category.dashboard', 'EN', 'Dashboard', NOW(), NOW()),
    ('permission.category.curriculum', 'EN', 'Curriculum', NOW(), NOW()),
    ('permission.category.organization', 'EN', 'Organization', NOW(), NOW()),
    ('permission.category.assessment', 'EN', 'Assessment', NOW(), NOW()),
    ('permission.category.gamification', 'EN', 'Gamification', NOW(), NOW()),
    ('permission.category.workspace', 'EN', 'Workspace', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- Permission Category translations (RU)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at) VALUES
    ('permission.category.users', 'RU', 'Пользователи', NOW(), NOW()),
    ('permission.category.security', 'RU', 'Безопасность', NOW(), NOW()),
    ('permission.category.audit', 'RU', 'Аудит', NOW(), NOW()),
    ('permission.category.settings', 'RU', 'Настройки', NOW(), NOW()),
    ('permission.category.dashboard', 'RU', 'Панель управления', NOW(), NOW()),
    ('permission.category.curriculum', 'RU', 'Учебный план', NOW(), NOW()),
    ('permission.category.organization', 'RU', 'Организация', NOW(), NOW()),
    ('permission.category.assessment', 'RU', 'Оценивание', NOW(), NOW()),
    ('permission.category.gamification', 'RU', 'Геймификация', NOW(), NOW()),
    ('permission.category.workspace', 'RU', 'Рабочее пространство', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- Role translations (RU)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at) VALUES
    ('role.system_admin.name', 'RU', 'Системный администратор', NOW(), NOW()),
    ('role.system_admin.description', 'RU', 'Полный доступ ко всем функциям и настройкам системы', NOW(), NOW()),
    ('role.administrator.name', 'RU', 'Администратор', NOW(), NOW()),
    ('role.administrator.description', 'RU', 'Административный доступ к управлению школой', NOW(), NOW()),
    ('role.content_manager.name', 'RU', 'Менеджер контента', NOW(), NOW()),
    ('role.content_manager.description', 'RU', 'Управление образовательным контентом и учебным планом', NOW(), NOW()),
    ('role.teacher.name', 'RU', 'Учитель', NOW(), NOW()),
    ('role.teacher.description', 'RU', 'Создание и управление классами, оценками и образовательным контентом', NOW(), NOW()),
    ('role.student.name', 'RU', 'Ученик', NOW(), NOW()),
    ('role.student.description', 'RU', 'Доступ к учебным материалам и просмотр оценок', NOW(), NOW()),
    ('role.parent.name', 'RU', 'Родитель', NOW(), NOW()),
    ('role.parent.description', 'RU', 'Мониторинг академической успеваемости ребёнка и школьных уведомлений', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

-- =============================================================================
-- Permission translations (RU)
-- =============================================================================
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at) VALUES
    -- DASHBOARD
    ('permission.dashboard_view.name', 'RU', 'Просмотр панели управления', NOW(), NOW()),
    ('permission.dashboard_view.description', 'RU', 'Просмотр панелей управления и данных', NOW(), NOW()),
    ('permission.dashboard_create.name', 'RU', 'Создание панели управления', NOW(), NOW()),
    ('permission.dashboard_create.description', 'RU', 'Создание новых панелей управления', NOW(), NOW()),
    ('permission.dashboard_edit.name', 'RU', 'Редактирование панели управления', NOW(), NOW()),
    ('permission.dashboard_edit.description', 'RU', 'Редактирование существующих панелей управления', NOW(), NOW()),
    ('permission.dashboard_delete.name', 'RU', 'Удаление панели управления', NOW(), NOW()),
    ('permission.dashboard_delete.description', 'RU', 'Удаление панелей управления', NOW(), NOW()),
    ('permission.dashboard_share.name', 'RU', 'Поделиться панелью управления', NOW(), NOW()),
    ('permission.dashboard_share.description', 'RU', 'Предоставление доступа к панелям управления другим пользователям', NOW(), NOW()),

    -- USERS
    ('permission.user_view.name', 'RU', 'Просмотр пользователей', NOW(), NOW()),
    ('permission.user_view.description', 'RU', 'Просмотр списка пользователей и их данных', NOW(), NOW()),
    ('permission.user_create.name', 'RU', 'Создание пользователей', NOW(), NOW()),
    ('permission.user_create.description', 'RU', 'Создание новых учётных записей пользователей', NOW(), NOW()),
    ('permission.user_edit.name', 'RU', 'Редактирование пользователей', NOW(), NOW()),
    ('permission.user_edit.description', 'RU', 'Изменение существующих учётных записей пользователей', NOW(), NOW()),
    ('permission.user_delete.name', 'RU', 'Удаление пользователей', NOW(), NOW()),
    ('permission.user_delete.description', 'RU', 'Мягкое удаление учётных записей пользователей', NOW(), NOW()),
    ('permission.user_activate.name', 'RU', 'Активация пользователей', NOW(), NOW()),
    ('permission.user_activate.description', 'RU', 'Разблокировка или восстановление учётных записей', NOW(), NOW()),
    ('permission.user_deactivate.name', 'RU', 'Деактивация пользователей', NOW(), NOW()),
    ('permission.user_deactivate.description', 'RU', 'Блокировка или отключение учётных записей', NOW(), NOW()),
    ('permission.user_reset_password.name', 'RU', 'Сброс пароля пользователя', NOW(), NOW()),
    ('permission.user_reset_password.description', 'RU', 'Сброс пароля пользователя', NOW(), NOW()),
    ('permission.user_force_logout.name', 'RU', 'Принудительный выход пользователя', NOW(), NOW()),
    ('permission.user_force_logout.description', 'RU', 'Принудительный завершение сеанса пользователя', NOW(), NOW()),
    ('permission.user_verify_email.name', 'RU', 'Подтверждение email пользователя', NOW(), NOW()),
    ('permission.user_verify_email.description', 'RU', 'Подтверждение адреса электронной почты пользователя', NOW(), NOW()),

    -- ROLES & PERMISSIONS (Security)
    ('permission.role_view.name', 'RU', 'Просмотр ролей', NOW(), NOW()),
    ('permission.role_view.description', 'RU', 'Просмотр ролей и назначений ролей', NOW(), NOW()),
    ('permission.role_assign.name', 'RU', 'Назначение ролей', NOW(), NOW()),
    ('permission.role_assign.description', 'RU', 'Назначение и отзыв системных ролей пользователям', NOW(), NOW()),
    ('permission.role_permission_assign.name', 'RU', 'Назначение разрешений ролям', NOW(), NOW()),
    ('permission.role_permission_assign.description', 'RU', 'Добавление или удаление разрешений у ролей', NOW(), NOW()),
    ('permission.permission_view.name', 'RU', 'Просмотр разрешений', NOW(), NOW()),
    ('permission.permission_view.description', 'RU', 'Просмотр назначений разрешений', NOW(), NOW()),
    ('permission.permission_grant.name', 'RU', 'Предоставление разрешений', NOW(), NOW()),
    ('permission.permission_grant.description', 'RU', 'Предоставление временных разрешений пользователям', NOW(), NOW()),
    ('permission.permission_revoke.name', 'RU', 'Отзыв разрешений', NOW(), NOW()),
    ('permission.permission_revoke.description', 'RU', 'Отзыв временных разрешений у пользователей', NOW(), NOW()),

    -- AUDIT
    ('permission.audit_view.name', 'RU', 'Просмотр журнала аудита', NOW(), NOW()),
    ('permission.audit_view.description', 'RU', 'Просмотр записей журнала аудита', NOW(), NOW()),
    ('permission.audit_export.name', 'RU', 'Экспорт журнала аудита', NOW(), NOW()),
    ('permission.audit_export.description', 'RU', 'Экспорт записей аудита для внешних систем', NOW(), NOW()),

    -- SETTINGS
    ('permission.settings_view.name', 'RU', 'Просмотр настроек', NOW(), NOW()),
    ('permission.settings_view.description', 'RU', 'Просмотр конфигурационных настроек системы', NOW(), NOW()),
    ('permission.settings_edit.name', 'RU', 'Редактирование настроек', NOW(), NOW()),
    ('permission.settings_edit.description', 'RU', 'Изменение конфигурационных настроек системы', NOW(), NOW()),
    ('permission.settings_manage.name', 'RU', 'Управление настройками', NOW(), NOW()),
    ('permission.settings_manage.description', 'RU', 'Управление настройками системы (устаревшее)', NOW(), NOW()),

    -- SYSTEM
    ('permission.system_health_view.name', 'RU', 'Просмотр состояния системы', NOW(), NOW()),
    ('permission.system_health_view.description', 'RU', 'Просмотр состояния платформы и данных мониторинга', NOW(), NOW()),
    ('permission.system_admin_create.name', 'RU', 'Создание системного администратора', NOW(), NOW()),
    ('permission.system_admin_create.description', 'RU', 'Создание новых учётных записей SYSTEM_ADMIN', NOW(), NOW()),
    ('permission.system_admin_invitation_resend.name', 'RU', 'Повторная отправка приглашения администратора', NOW(), NOW()),
    ('permission.system_admin_invitation_resend.description', 'RU', 'Повторная отправка приглашения системному администратору', NOW(), NOW()),

    -- ACCESS RECOVERY
    ('permission.access_recovery_manage.name', 'RU', 'Управление восстановлением доступа', NOW(), NOW()),
    ('permission.access_recovery_manage.description', 'RU', 'Массовый сброс паролей и операции восстановления доступа', NOW(), NOW()),
    ('permission.access_recovery_view.name', 'RU', 'Просмотр восстановления доступа', NOW(), NOW()),
    ('permission.access_recovery_view.description', 'RU', 'Просмотр операций восстановления доступа', NOW(), NOW()),
    ('permission.access_recovery_reset_password.name', 'RU', 'Сброс пароля восстановления доступа', NOW(), NOW()),
    ('permission.access_recovery_reset_password.description', 'RU', 'Массовый сброс паролей и операции восстановления доступа', NOW(), NOW()),

    -- ORGANIZATION
    ('permission.organization_view.name', 'RU', 'Просмотр организаций', NOW(), NOW()),
    ('permission.organization_view.description', 'RU', 'Просмотр информации об организациях', NOW(), NOW()),
    ('permission.organization_create.name', 'RU', 'Создание организации', NOW(), NOW()),
    ('permission.organization_create.description', 'RU', 'Создание новых организаций', NOW(), NOW()),
    ('permission.organization_edit.name', 'RU', 'Редактирование организации', NOW(), NOW()),
    ('permission.organization_edit.description', 'RU', 'Изменение настроек организации', NOW(), NOW()),
    ('permission.organization_delete.name', 'RU', 'Удаление организации', NOW(), NOW()),
    ('permission.organization_delete.description', 'RU', 'Удаление организаций', NOW(), NOW()),

    -- MEMBERSHIP
    ('permission.membership_view.name', 'RU', 'Просмотр участий', NOW(), NOW()),
    ('permission.membership_view.description', 'RU', 'Просмотр участий в организации', NOW(), NOW()),
    ('permission.membership_create.name', 'RU', 'Создание участия', NOW(), NOW()),
    ('permission.membership_create.description', 'RU', 'Добавление участников в организацию', NOW(), NOW()),
    ('permission.membership_edit.name', 'RU', 'Редактирование участия', NOW(), NOW()),
    ('permission.membership_edit.description', 'RU', 'Изменение ролей участников организации', NOW(), NOW()),
    ('permission.membership_delete.name', 'RU', 'Удаление участия', NOW(), NOW()),
    ('permission.membership_delete.description', 'RU', 'Удаление участников из организации', NOW(), NOW()),

    -- INVITATION
    ('permission.invitation_view.name', 'RU', 'Просмотр приглашений', NOW(), NOW()),
    ('permission.invitation_view.description', 'RU', 'Просмотр приглашений', NOW(), NOW()),
    ('permission.invitation_create.name', 'RU', 'Создание приглашения', NOW(), NOW()),
    ('permission.invitation_create.description', 'RU', 'Отправка приглашений новым пользователям', NOW(), NOW()),
    ('permission.invitation_revoke.name', 'RU', 'Отзыв приглашения', NOW(), NOW()),
    ('permission.invitation_revoke.description', 'RU', 'Отзыв ожидающих приглашений', NOW(), NOW()),

    -- PROFILES
    ('permission.teacher_profile_view.name', 'RU', 'Просмотр профилей учителей', NOW(), NOW()),
    ('permission.teacher_profile_view.description', 'RU', 'Просмотр информации профилей учителей', NOW(), NOW()),
    ('permission.teacher_profile_edit.name', 'RU', 'Редактирование профилей учителей', NOW(), NOW()),
    ('permission.teacher_profile_edit.description', 'RU', 'Редактирование информации профилей учителей', NOW(), NOW()),
    ('permission.student_profile_view.name', 'RU', 'Просмотр профилей учеников', NOW(), NOW()),
    ('permission.student_profile_view.description', 'RU', 'Просмотр информации профилей учеников', NOW(), NOW()),
    ('permission.student_profile_edit.name', 'RU', 'Редактирование профилей учеников', NOW(), NOW()),
    ('permission.student_profile_edit.description', 'RU', 'Редактирование информации профилей учеников', NOW(), NOW()),
    ('permission.parent_profile_view.name', 'RU', 'Просмотр профилей родителей', NOW(), NOW()),
    ('permission.parent_profile_view.description', 'RU', 'Просмотр информации профилей родителей', NOW(), NOW()),
    ('permission.parent_profile_edit.name', 'RU', 'Редактирование профилей родителей', NOW(), NOW()),
    ('permission.parent_profile_edit.description', 'RU', 'Редактирование информации профилей родителей', NOW(), NOW()),

    -- ONBOARDING
    ('permission.onboarding_view.name', 'RU', 'Просмотр адаптации', NOW(), NOW()),
    ('permission.onboarding_view.description', 'RU', 'Просмотр процесса и прогресса адаптации', NOW(), NOW()),
    ('permission.onboarding_answer.name', 'RU', 'Ответы на адаптацию', NOW(), NOW()),
    ('permission.onboarding_answer.description', 'RU', 'Отправка ответов на вопросы адаптации', NOW(), NOW()),

    -- DICTIONARIES (CURRICULUM)
    ('permission.subject_manage.name', 'RU', 'Управление предметами', NOW(), NOW()),
    ('permission.subject_manage.description', 'RU', 'Создание, обновление и удаление школьных предметов', NOW(), NOW()),
    ('permission.subject_type_manage.name', 'RU', 'Управление типами предметов', NOW(), NOW()),
    ('permission.subject_type_manage.description', 'RU', 'Создание, обновление и удаление типов предметов', NOW(), NOW()),
    ('permission.tag_manage.name', 'RU', 'Управление тегами', NOW(), NOW()),
    ('permission.tag_manage.description', 'RU', 'Создание, обновление и удаление тегов', NOW(), NOW()),
    ('permission.grade_scale_manage.name', 'RU', 'Управление шкалами оценок', NOW(), NOW()),
    ('permission.grade_scale_manage.description', 'RU', 'Создание, обновление и удаление шкал оценивания', NOW(), NOW()),
    ('permission.grade_value_manage.name', 'RU', 'Управление значениями оценок', NOW(), NOW()),
    ('permission.grade_value_manage.description', 'RU', 'Создание, обновление и удаление значений оценок в шкалах', NOW(), NOW()),
    ('permission.grade_rule_manage.name', 'RU', 'Управление правилами оценок', NOW(), NOW()),
    ('permission.grade_rule_manage.description', 'RU', 'Создание, обновление и удаление правил оценивания', NOW(), NOW()),
    ('permission.grade_level_manage.name', 'RU', 'Управление классами', NOW(), NOW()),
    ('permission.grade_level_manage.description', 'RU', 'Создание, обновление и удаление школьных классов', NOW(), NOW()),

    -- CLASS
    ('permission.class_template_manage.name', 'RU', 'Управление шаблонами классов', NOW(), NOW()),
    ('permission.class_template_manage.description', 'RU', 'Создание, обновление и удаление шаблонов классов', NOW(), NOW()),
    ('permission.class_letter_manage.name', 'RU', 'Управление литерами классов', NOW(), NOW()),
    ('permission.class_letter_manage.description', 'RU', 'Создание, обновление и удаление литер классов', NOW(), NOW()),
    ('permission.school_class_view.name', 'RU', 'Просмотр школьных классов', NOW(), NOW()),
    ('permission.school_class_view.description', 'RU', 'Просмотр экземпляров школьных классов', NOW(), NOW()),
    ('permission.school_class_create.name', 'RU', 'Создание школьного класса', NOW(), NOW()),
    ('permission.school_class_create.description', 'RU', 'Создание новых экземпляров школьных классов', NOW(), NOW()),
    ('permission.school_class_edit.name', 'RU', 'Редактирование школьного класса', NOW(), NOW()),
    ('permission.school_class_edit.description', 'RU', 'Изменение экземпляров школьных классов', NOW(), NOW()),
    ('permission.school_class_delete.name', 'RU', 'Удаление школьного класса', NOW(), NOW()),
    ('permission.school_class_delete.description', 'RU', 'Удаление экземпляров школьных классов', NOW(), NOW()),

    -- ASSESSMENT: COURSE
    ('permission.course_view.name', 'RU', 'Просмотр курсов', NOW(), NOW()),
    ('permission.course_view.description', 'RU', 'Просмотр курсов', NOW(), NOW()),
    ('permission.course_create.name', 'RU', 'Создание курса', NOW(), NOW()),
    ('permission.course_create.description', 'RU', 'Создание новых курсов', NOW(), NOW()),
    ('permission.course_edit.name', 'RU', 'Редактирование курса', NOW(), NOW()),
    ('permission.course_edit.description', 'RU', 'Изменение существующих курсов', NOW(), NOW()),
    ('permission.course_delete.name', 'RU', 'Удаление курса', NOW(), NOW()),
    ('permission.course_delete.description', 'RU', 'Удаление курсов', NOW(), NOW()),

    -- ASSESSMENT: GRADE
    ('permission.grade_view.name', 'RU', 'Просмотр оценок', NOW(), NOW()),
    ('permission.grade_view.description', 'RU', 'Просмотр оценок учеников (область определяется ролью)', NOW(), NOW()),
    ('permission.grade_create.name', 'RU', 'Создание оценки', NOW(), NOW()),
    ('permission.grade_create.description', 'RU', 'Создание записей оценок для учеников', NOW(), NOW()),
    ('permission.grade_edit.name', 'RU', 'Редактирование оценки', NOW(), NOW()),
    ('permission.grade_edit.description', 'RU', 'Изменение существующих записей оценок', NOW(), NOW()),
    ('permission.grade_approve.name', 'RU', 'Утверждение оценки', NOW(), NOW()),
    ('permission.grade_approve.description', 'RU', 'Утверждение ожидающих записей оценок', NOW(), NOW()),
    ('permission.grade_reject.name', 'RU', 'Отклонение оценки', NOW(), NOW()),
    ('permission.grade_reject.description', 'RU', 'Отклонение ожидающих записей оценок', NOW(), NOW()),

    -- CURRICULUM: TOPIC
    ('permission.topic_view.name', 'RU', 'Просмотр тем', NOW(), NOW()),
    ('permission.topic_view.description', 'RU', 'Просмотр образовательных тем', NOW(), NOW()),
    ('permission.topic_create.name', 'RU', 'Создание темы', NOW(), NOW()),
    ('permission.topic_create.description', 'RU', 'Создание образовательных тем', NOW(), NOW()),
    ('permission.topic_edit.name', 'RU', 'Редактирование темы', NOW(), NOW()),
    ('permission.topic_edit.description', 'RU', 'Редактирование образовательных тем', NOW(), NOW()),
    ('permission.topic_delete.name', 'RU', 'Удаление темы', NOW(), NOW()),
    ('permission.topic_delete.description', 'RU', 'Удаление образовательных тем', NOW(), NOW()),
    ('permission.topic_publish.name', 'RU', 'Публикация темы', NOW(), NOW()),
    ('permission.topic_publish.description', 'RU', 'Публикация тем', NOW(), NOW()),
    ('permission.topic_archive.name', 'RU', 'Архивация темы', NOW(), NOW()),
    ('permission.topic_archive.description', 'RU', 'Архивация тем', NOW(), NOW()),
    ('permission.topic_restore.name', 'RU', 'Восстановление темы', NOW(), NOW()),
    ('permission.topic_restore.description', 'RU', 'Восстановление архивированных тем', NOW(), NOW()),

    -- CURRICULUM: CHAPTER
    ('permission.chapter_view.name', 'RU', 'Просмотр глав', NOW(), NOW()),
    ('permission.chapter_view.description', 'RU', 'Просмотр глав', NOW(), NOW()),
    ('permission.chapter_create.name', 'RU', 'Создание главы', NOW(), NOW()),
    ('permission.chapter_create.description', 'RU', 'Создание глав', NOW(), NOW()),
    ('permission.chapter_edit.name', 'RU', 'Редактирование главы', NOW(), NOW()),
    ('permission.chapter_edit.description', 'RU', 'Редактирование глав', NOW(), NOW()),
    ('permission.chapter_delete.name', 'RU', 'Удаление главы', NOW(), NOW()),
    ('permission.chapter_delete.description', 'RU', 'Удаление глав', NOW(), NOW()),
    ('permission.chapter_publish.name', 'RU', 'Публикация главы', NOW(), NOW()),
    ('permission.chapter_publish.description', 'RU', 'Публикация глав', NOW(), NOW()),
    ('permission.chapter_archive.name', 'RU', 'Архивация главы', NOW(), NOW()),
    ('permission.chapter_archive.description', 'RU', 'Архивация глав', NOW(), NOW()),
    ('permission.chapter_restore.name', 'RU', 'Восстановление главы', NOW(), NOW()),
    ('permission.chapter_restore.description', 'RU', 'Восстановление архивированных глав', NOW(), NOW()),

    -- CURRICULUM: LESSON
    ('permission.lesson_view.name', 'RU', 'Просмотр уроков', NOW(), NOW()),
    ('permission.lesson_view.description', 'RU', 'Просмотр уроков', NOW(), NOW()),
    ('permission.lesson_create.name', 'RU', 'Создание урока', NOW(), NOW()),
    ('permission.lesson_create.description', 'RU', 'Создание уроков', NOW(), NOW()),
    ('permission.lesson_edit.name', 'RU', 'Редактирование урока', NOW(), NOW()),
    ('permission.lesson_edit.description', 'RU', 'Редактирование уроков', NOW(), NOW()),
    ('permission.lesson_delete.name', 'RU', 'Удаление урока', NOW(), NOW()),
    ('permission.lesson_delete.description', 'RU', 'Удаление уроков', NOW(), NOW()),
    ('permission.lesson_publish.name', 'RU', 'Публикация урока', NOW(), NOW()),
    ('permission.lesson_publish.description', 'RU', 'Публикация уроков', NOW(), NOW()),
    ('permission.lesson_archive.name', 'RU', 'Архивация урока', NOW(), NOW()),
    ('permission.lesson_archive.description', 'RU', 'Архивация уроков', NOW(), NOW()),
    ('permission.lesson_restore.name', 'RU', 'Восстановление урока', NOW(), NOW()),
    ('permission.lesson_restore.description', 'RU', 'Восстановление архивированных уроков', NOW(), NOW()),

    -- CURRICULUM: ACTIVITY
    ('permission.activity_view.name', 'RU', 'Просмотр активностей', NOW(), NOW()),
    ('permission.activity_view.description', 'RU', 'Просмотр активностей', NOW(), NOW()),
    ('permission.activity_create.name', 'RU', 'Создание активности', NOW(), NOW()),
    ('permission.activity_create.description', 'RU', 'Создание активностей', NOW(), NOW()),
    ('permission.activity_edit.name', 'RU', 'Редактирование активности', NOW(), NOW()),
    ('permission.activity_edit.description', 'RU', 'Редактирование активностей', NOW(), NOW()),
    ('permission.activity_delete.name', 'RU', 'Удаление активности', NOW(), NOW()),
    ('permission.activity_delete.description', 'RU', 'Удаление активностей', NOW(), NOW()),
    ('permission.activity_publish.name', 'RU', 'Публикация активности', NOW(), NOW()),
    ('permission.activity_publish.description', 'RU', 'Публикация активностей', NOW(), NOW()),
    ('permission.activity_archive.name', 'RU', 'Архивация активности', NOW(), NOW()),
    ('permission.activity_archive.description', 'RU', 'Архивация активностей', NOW(), NOW()),
    ('permission.activity_restore.name', 'RU', 'Восстановление активности', NOW(), NOW()),
    ('permission.activity_restore.description', 'RU', 'Восстановление архивированных активностей', NOW(), NOW()),

    -- ASSESSMENT: QUIZ
    ('permission.quiz_view.name', 'RU', 'Просмотр тестов', NOW(), NOW()),
    ('permission.quiz_view.description', 'RU', 'Просмотр тестов', NOW(), NOW()),
    ('permission.quiz_create.name', 'RU', 'Создание теста', NOW(), NOW()),
    ('permission.quiz_create.description', 'RU', 'Создание тестов', NOW(), NOW()),
    ('permission.quiz_edit.name', 'RU', 'Редактирование теста', NOW(), NOW()),
    ('permission.quiz_edit.description', 'RU', 'Редактирование тестов', NOW(), NOW()),
    ('permission.quiz_delete.name', 'RU', 'Удаление теста', NOW(), NOW()),
    ('permission.quiz_delete.description', 'RU', 'Удаление тестов', NOW(), NOW()),
    ('permission.quiz_publish.name', 'RU', 'Публикация теста', NOW(), NOW()),
    ('permission.quiz_publish.description', 'RU', 'Публикация тестов', NOW(), NOW()),
    ('permission.quiz_archive.name', 'RU', 'Архивация теста', NOW(), NOW()),
    ('permission.quiz_archive.description', 'RU', 'Архивация тестов', NOW(), NOW()),
    ('permission.quiz_review.name', 'RU', 'Рецензирование теста', NOW(), NOW()),
    ('permission.quiz_review.description', 'RU', 'Отправка тестов на рецензирование', NOW(), NOW()),
    ('permission.quiz_assign.name', 'RU', 'Назначение теста', NOW(), NOW()),
    ('permission.quiz_assign.description', 'RU', 'Назначение тестов', NOW(), NOW()),
    ('permission.quiz_attempt.name', 'RU', 'Прохождение теста', NOW(), NOW()),
    ('permission.quiz_attempt.description', 'RU', 'Прохождение тестов', NOW(), NOW()),

    -- ASSESSMENT: QUESTION
    ('permission.question_view.name', 'RU', 'Просмотр вопросов', NOW(), NOW()),
    ('permission.question_view.description', 'RU', 'Просмотр вопросов', NOW(), NOW()),
    ('permission.question_create.name', 'RU', 'Создание вопроса', NOW(), NOW()),
    ('permission.question_create.description', 'RU', 'Создание вопросов', NOW(), NOW()),
    ('permission.question_edit.name', 'RU', 'Редактирование вопроса', NOW(), NOW()),
    ('permission.question_edit.description', 'RU', 'Редактирование вопросов', NOW(), NOW()),
    ('permission.question_delete.name', 'RU', 'Удаление вопроса', NOW(), NOW()),
    ('permission.question_delete.description', 'RU', 'Удаление вопросов', NOW(), NOW()),
    ('permission.question_publish.name', 'RU', 'Публикация вопроса', NOW(), NOW()),
    ('permission.question_publish.description', 'RU', 'Публикация вопросов', NOW(), NOW()),
    ('permission.question_archive.name', 'RU', 'Архивация вопроса', NOW(), NOW()),
    ('permission.question_archive.description', 'RU', 'Архивация вопросов', NOW(), NOW()),
    ('permission.question_review.name', 'RU', 'Рецензирование вопроса', NOW(), NOW()),
    ('permission.question_review.description', 'RU', 'Отправка вопросов на рецензирование', NOW(), NOW()),
    ('permission.question_answer.name', 'RU', 'Ответ на вопрос', NOW(), NOW()),
    ('permission.question_answer.description', 'RU', 'Ответы на вопросы', NOW(), NOW()),

    -- CURRICULUM: PROGRAM
    ('permission.program_view.name', 'RU', 'Просмотр программ', NOW(), NOW()),
    ('permission.program_view.description', 'RU', 'Просмотр программ', NOW(), NOW()),
    ('permission.program_create.name', 'RU', 'Создание программы', NOW(), NOW()),
    ('permission.program_create.description', 'RU', 'Создание программ', NOW(), NOW()),
    ('permission.program_edit.name', 'RU', 'Редактирование программы', NOW(), NOW()),
    ('permission.program_edit.description', 'RU', 'Редактирование программ', NOW(), NOW()),
    ('permission.program_delete.name', 'RU', 'Удаление программы', NOW(), NOW()),
    ('permission.program_delete.description', 'RU', 'Удаление программ', NOW(), NOW()),
    ('permission.program_activate.name', 'RU', 'Активация программы', NOW(), NOW()),
    ('permission.program_activate.description', 'RU', 'Активация программ', NOW(), NOW()),
    ('permission.program_deactivate.name', 'RU', 'Деактивация программы', NOW(), NOW()),
    ('permission.program_deactivate.description', 'RU', 'Деактивация программ', NOW(), NOW()),

    -- CURRICULUM: CURRICULUM
    ('permission.curriculum_view.name', 'RU', 'Просмотр учебного плана', NOW(), NOW()),
    ('permission.curriculum_view.description', 'RU', 'Просмотр структуры учебного плана', NOW(), NOW()),
    ('permission.curriculum_create.name', 'RU', 'Создание учебного плана', NOW(), NOW()),
    ('permission.curriculum_create.description', 'RU', 'Создание записей учебного плана', NOW(), NOW()),
    ('permission.curriculum_edit.name', 'RU', 'Редактирование учебного плана', NOW(), NOW()),
    ('permission.curriculum_edit.description', 'RU', 'Редактирование записей учебного плана', NOW(), NOW()),
    ('permission.curriculum_publish.name', 'RU', 'Публикация учебного плана', NOW(), NOW()),
    ('permission.curriculum_publish.description', 'RU', 'Публикация записей учебного плана', NOW(), NOW()),
    ('permission.curriculum_archive.name', 'RU', 'Архивация учебного плана', NOW(), NOW()),
    ('permission.curriculum_archive.description', 'RU', 'Архивация записей учебного плана', NOW(), NOW()),
    ('permission.curriculum_restore.name', 'RU', 'Восстановление учебного плана', NOW(), NOW()),
    ('permission.curriculum_restore.description', 'RU', 'Восстановление архивированных записей учебного плана', NOW(), NOW()),

    -- DEPRECATED: GRADE_SUBJECT (still need translations for backward compatibility)
    ('permission.grade_subject_view.name', 'RU', 'Просмотр предметов класса', NOW(), NOW()),
    ('permission.grade_subject_view.description', 'RU', 'Просмотр комбинаций предметов и классов', NOW(), NOW()),
    ('permission.grade_subject_create.name', 'RU', 'Создание предмета класса', NOW(), NOW()),
    ('permission.grade_subject_create.description', 'RU', 'Создание новых комбинаций предметов и классов', NOW(), NOW()),
    ('permission.grade_subject_edit.name', 'RU', 'Редактирование предмета класса', NOW(), NOW()),
    ('permission.grade_subject_edit.description', 'RU', 'Изменение существующих комбинаций предметов и классов', NOW(), NOW()),
    ('permission.grade_subject_delete.name', 'RU', 'Удаление предмета класса', NOW(), NOW()),
    ('permission.grade_subject_delete.description', 'RU', 'Удаление комбинаций предметов и классов', NOW(), NOW()),
    ('permission.grade_subject_publish.name', 'RU', 'Публикация предмета класса', NOW(), NOW()),
    ('permission.grade_subject_publish.description', 'RU', 'Публикация комбинаций предметов и классов', NOW(), NOW()),
    ('permission.grade_subject_archive.name', 'RU', 'Архивация предмета класса', NOW(), NOW()),
    ('permission.grade_subject_archive.description', 'RU', 'Архивация комбинаций предметов и классов', NOW(), NOW()),
    ('permission.grade_subject_restore.name', 'RU', 'Восстановление предмета класса', NOW(), NOW()),
    ('permission.grade_subject_restore.description', 'RU', 'Восстановление архивированных комбинаций предметов и классов', NOW(), NOW()),

    -- CURRICULUM: PROGRAM_CURRICULUM
    ('permission.program_curriculum_view.name', 'RU', 'Просмотр учебных планов программ', NOW(), NOW()),
    ('permission.program_curriculum_view.description', 'RU', 'Просмотр версий учебных планов', NOW(), NOW()),
    ('permission.program_curriculum_create.name', 'RU', 'Создание учебного плана программы', NOW(), NOW()),
    ('permission.program_curriculum_create.description', 'RU', 'Создание версий учебных планов', NOW(), NOW()),
    ('permission.program_curriculum_edit.name', 'RU', 'Редактирование учебного плана программы', NOW(), NOW()),
    ('permission.program_curriculum_edit.description', 'RU', 'Редактирование версий учебных планов', NOW(), NOW()),
    ('permission.program_curriculum_delete.name', 'RU', 'Удаление учебного плана программы', NOW(), NOW()),
    ('permission.program_curriculum_delete.description', 'RU', 'Удаление версий учебных планов', NOW(), NOW()),
    ('permission.program_curriculum_activate.name', 'RU', 'Активация учебного плана программы', NOW(), NOW()),
    ('permission.program_curriculum_activate.description', 'RU', 'Активация версий учебных планов', NOW(), NOW()),
    ('permission.program_curriculum_deactivate.name', 'RU', 'Деактивация учебного плана программы', NOW(), NOW()),
    ('permission.program_curriculum_deactivate.description', 'RU', 'Деактивация версий учебных планов', NOW(), NOW()),
    ('permission.program_curriculum_archive.name', 'RU', 'Архивация учебного плана программы', NOW(), NOW()),
    ('permission.program_curriculum_archive.description', 'RU', 'Архивация версий учебных планов', NOW(), NOW()),
    ('permission.program_curriculum_restore.name', 'RU', 'Восстановление учебного плана программы', NOW(), NOW()),
    ('permission.program_curriculum_restore.description', 'RU', 'Восстановление архивированных версий учебных планов', NOW(), NOW()),

    -- CURRICULUM: CURRICULUM_GRADE_SUBJECT
    ('permission.curriculum_grade_subject_view.name', 'RU', 'Просмотр предметов учебного плана', NOW(), NOW()),
    ('permission.curriculum_grade_subject_view.description', 'RU', 'Просмотр предметов в учебных планах классов', NOW(), NOW()),
    ('permission.curriculum_grade_subject_create.name', 'RU', 'Создание предмета учебного плана', NOW(), NOW()),
    ('permission.curriculum_grade_subject_create.description', 'RU', 'Добавление предметов в учебные планы классов', NOW(), NOW()),
    ('permission.curriculum_grade_subject_edit.name', 'RU', 'Редактирование предмета учебного плана', NOW(), NOW()),
    ('permission.curriculum_grade_subject_edit.description', 'RU', 'Редактирование предметов в учебных планах классов', NOW(), NOW()),
    ('permission.curriculum_grade_subject_delete.name', 'RU', 'Удаление предмета учебного плана', NOW(), NOW()),
    ('permission.curriculum_grade_subject_delete.description', 'RU', 'Удаление предметов из учебных планов классов', NOW(), NOW()),
    ('permission.curriculum_grade_subject_activate.name', 'RU', 'Активация предмета учебного плана', NOW(), NOW()),
    ('permission.curriculum_grade_subject_activate.description', 'RU', 'Активация предметов в учебных планах классов', NOW(), NOW()),
    ('permission.curriculum_grade_subject_deactivate.name', 'RU', 'Деактивация предмета учебного плана', NOW(), NOW()),
    ('permission.curriculum_grade_subject_deactivate.description', 'RU', 'Деактивация предметов в учебных планах классов', NOW(), NOW()),

    -- CURRICULUM: TOPIC_PROPOSAL
    ('permission.topic_proposal_view.name', 'RU', 'Просмотр предложений тем', NOW(), NOW()),
    ('permission.topic_proposal_view.description', 'RU', 'Просмотр предложений тем', NOW(), NOW()),
    ('permission.topic_proposal_create.name', 'RU', 'Создание предложения темы', NOW(), NOW()),
    ('permission.topic_proposal_create.description', 'RU', 'Создание предложений тем', NOW(), NOW()),
    ('permission.topic_proposal_moderate.name', 'RU', 'Модерация предложений тем', NOW(), NOW()),
    ('permission.topic_proposal_moderate.description', 'RU', 'Модерация предложений тем', NOW(), NOW()),

    -- SECURITY: DELEGATION RULE
    ('permission.delegation_rule_view.name', 'RU', 'Просмотр правил делегирования', NOW(), NOW()),
    ('permission.delegation_rule_view.description', 'RU', 'Просмотр правил делегирования разрешений', NOW(), NOW()),
    ('permission.delegation_rule_create.name', 'RU', 'Создание правила делегирования', NOW(), NOW()),
    ('permission.delegation_rule_create.description', 'RU', 'Создание правил делегирования разрешений', NOW(), NOW()),
    ('permission.delegation_rule_edit.name', 'RU', 'Редактирование правила делегирования', NOW(), NOW()),
    ('permission.delegation_rule_edit.description', 'RU', 'Изменение правил делегирования разрешений', NOW(), NOW()),
    ('permission.delegation_rule_delete.name', 'RU', 'Удаление правила делегирования', NOW(), NOW()),
    ('permission.delegation_rule_delete.description', 'RU', 'Удаление правил делегирования разрешений', NOW(), NOW()),

    -- WORKSPACE
    ('permission.system_workspace.name', 'RU', 'Системное рабочее пространство', NOW(), NOW()),
    ('permission.system_workspace.description', 'RU', 'Доступ к рабочему пространству системного администрирования', NOW(), NOW()),
    ('permission.admin_workspace.name', 'RU', 'Административное рабочее пространство', NOW(), NOW()),
    ('permission.admin_workspace.description', 'RU', 'Доступ к административному рабочему пространству', NOW(), NOW()),
    ('permission.content_workspace.name', 'RU', 'Рабочее пространство контента', NOW(), NOW()),
    ('permission.content_workspace.description', 'RU', 'Доступ к рабочему пространству управления контентом', NOW(), NOW()),
    ('permission.teacher_workspace.name', 'RU', 'Рабочее пространство учителя', NOW(), NOW()),
    ('permission.teacher_workspace.description', 'RU', 'Доступ к рабочему пространству учителя', NOW(), NOW()),
    ('permission.student_workspace.name', 'RU', 'Рабочее пространство ученика', NOW(), NOW()),
    ('permission.student_workspace.description', 'RU', 'Доступ к рабочему пространству ученика', NOW(), NOW()),
    ('permission.parent_workspace.name', 'RU', 'Рабочее пространство родителя', NOW(), NOW()),
    ('permission.parent_workspace.description', 'RU', 'Доступ к рабочему пространству родителя', NOW(), NOW()),

    -- GAMIFICATION
    ('permission.achievement_manage.name', 'RU', 'Управление достижениями', NOW(), NOW()),
    ('permission.achievement_manage.description', 'RU', 'Создание, обновление и удаление достижений', NOW(), NOW()),
    ('permission.reward_manage.name', 'RU', 'Управление наградами', NOW(), NOW()),
    ('permission.reward_manage.description', 'RU', 'Создание, обновление и удаление наград', NOW(), NOW()),
    ('permission.title_manage.name', 'RU', 'Управление титулами', NOW(), NOW()),
    ('permission.title_manage.description', 'RU', 'Создание, обновление и удаление титулов', NOW(), NOW()),
    ('permission.gamification_rule_manage.name', 'RU', 'Управление правилами геймификации', NOW(), NOW()),
    ('permission.gamification_rule_manage.description', 'RU', 'Создание, обновление и удаление правил геймификации', NOW(), NOW()),

    -- REPORTS
    ('permission.report_view.name', 'RU', 'Просмотр отчётов', NOW(), NOW()),
    ('permission.report_view.description', 'RU', 'Просмотр системных отчётов', NOW(), NOW()),
    ('permission.report_generate.name', 'RU', 'Генерация отчётов', NOW(), NOW()),
    ('permission.report_generate.description', 'RU', 'Генерация системных отчётов', NOW(), NOW())

ON CONFLICT (translation_key, language) DO NOTHING;
