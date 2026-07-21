-- =============================================================================
-- V54: Add short_description and long_description to permissions
-- =============================================================================
-- Makes every permission self-documenting: an administrator can understand
-- the purpose, scope, and limitations of each permission without referring
-- to external documentation.
--
-- All descriptions are written in Russian for the educational platform audience.
-- =============================================================================

-- Step 1: Add nullable columns first
ALTER TABLE permissions
    ADD COLUMN IF NOT EXISTS short_description VARCHAR(500),
    ADD COLUMN IF NOT EXISTS long_description TEXT;

-- Step 2: Populate short_description and long_description for ALL permissions
-- Using UPDATE by code (unique constraint) for safety.

-- ===================== DASHBOARD =====================
UPDATE permissions SET
    short_description = 'Просмотр панели управления и её данных.',
    long_description = 'Позволяет открывать панель управления и просматривать её содержимое: виджеты, графики, сводки и другие элементы. Не предоставляет прав на изменение или настройку панели.'
WHERE code = 'DASHBOARD_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых панелей управления.',
    long_description = 'Позволяет создавать новые панели управления, добавлять виджеты и настраивать их расположение. Не позволяет изменять или удалять существующие панели.'
WHERE code = 'DASHBOARD_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих панелей управления.',
    long_description = 'Позволяет изменять настройки, расположение виджетов и параметры существующих панелей управления. Не позволяет создавать новые панели или удалять существующие.'
WHERE code = 'DASHBOARD_EDIT';

UPDATE permissions SET
    short_description = 'Удаление панелей управления.',
    long_description = 'Позволяет удалять панели управления. Действие необратимо: удалённая панель не может быть восстановлена.'
WHERE code = 'DASHBOARD_DELETE';

UPDATE permissions SET
    short_description = 'Обмен панелями управления с другими пользователями.',
    long_description = 'Позволяет предоставлять доступ к панелям управления другим пользователям платформы. Не позволяет изменять или удалять панели.'
WHERE code = 'DASHBOARD_SHARE';

-- ===================== USER =====================
UPDATE permissions SET
    short_description = 'Просмотр списка пользователей и их данных.',
    long_description = 'Позволяет открывать раздел пользователей, просматривать список учётных записей, их профили и основную информацию. Не предоставляет прав на изменение данных.'
WHERE code = 'USER_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых учётных записей пользователей.',
    long_description = 'Позволяет создавать новые учётные записи пользователей, заполнять их основные данные и назначать первоначальные роли. Не позволяет изменять или удалять существующие учётные записи.'
WHERE code = 'USER_CREATE';

UPDATE permissions SET
    short_description = 'Изменение данных существующих пользователей.',
    long_description = 'Позволяет изменять личные данные, контактную информацию и настройки существующих пользователей. Не позволяет создавать новых пользователей или удалять существующих.'
WHERE code = 'USER_EDIT';

UPDATE permissions SET
    short_description = 'Мягкое удаление учётных записей пользователей.',
    long_description = 'Позволяет деактивировать учётные записи пользователей (мягкое удаление). Пользователи не удаляются физически, а переводятся в неактивное состояние. Не позволяет восстанавливать удалённые записи.'
WHERE code = 'USER_DELETE';

UPDATE permissions SET
    short_description = 'Активация заблокированных учётных записей.',
    long_description = 'Позволяет разблокировать и активировать ранее деактивированные учётные записи пользователей. Не позволяет деактивировать учётные записи.'
WHERE code = 'USER_ACTIVATE';

UPDATE permissions SET
    short_description = 'Блокировка учётных записей пользователей.',
    long_description = 'Позволяет деактивировать (заблокировать) учётные записи пользователей, прекращая их доступ к системе. Не позволяет активировать заблокированные учётные записи.'
WHERE code = 'USER_DEACTIVATE';

UPDATE permissions SET
    short_description = 'Сброс пароля пользователя.',
    long_description = 'Позволяет сбрасывать пароль любого пользователя и устанавливать новый. Используется при утрате доступа к учётной записи. Не позволяет изменять другие данные пользователя.'
WHERE code = 'USER_RESET_PASSWORD';

UPDATE permissions SET
    short_description = 'Принудительный выход пользователя из системы.',
    long_description = 'Позволяет принудительно завершить все активные сессии пользователя. Пользователю потребуется повторная авторизация. Не позволяет изменять данные или пароль пользователя.'
WHERE code = 'USER_FORCE_LOGOUT';

UPDATE permissions SET
    short_description = 'Подтверждение адреса электронной почты пользователя.',
    long_description = 'Позволяет подтвердить адрес электронной почты пользователя без отправки письма. Используется при необходимости ускорить активацию учётной записи.'
WHERE code = 'USER_EMAIL_VERIFY';

-- ===================== ROLE =====================
UPDATE permissions SET
    short_description = 'Просмотр списка ролей и их назначений.',
    long_description = 'Позволяет открывать раздел ролей, просматривать существующие роли и их состав. Не предоставляет прав на изменение ролей или их назначение.'
WHERE code = 'ROLE_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых ролей пользователей.',
    long_description = 'Позволяет создавать новые роли пользователей, задавать их название и описание. Не позволяет изменять или удалять существующие роли.'
WHERE code = 'ROLE_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих ролей.',
    long_description = 'Позволяет изменять название, описание и набор разрешений существующих ролей. Не позволяет создавать новые роли или удалять существующие.'
WHERE code = 'ROLE_EDIT';

UPDATE permissions SET
    short_description = 'Удаление ролей пользователей.',
    long_description = 'Позволяет удалять роли пользователей. Удаление роли автоматически отзывает её у всех пользователей. Действие необратимо.'
WHERE code = 'ROLE_DELETE';

UPDATE permissions SET
    short_description = 'Назначение ролей пользователям.',
    long_description = 'Позволяет назначать и отзывать роли у пользователей. Не позволяет изменять состав разрешений внутри роли — для этого используется отдельное разрешение.'
WHERE code = 'ROLE_ASSIGN';

UPDATE permissions SET
    short_description = 'Изменение набора разрешений в роли.',
    long_description = 'Позволяет добавлять и удалять разрешения в составе роли. Даёт полный контроль над набором прав, доступных пользователям с данной ролью. Не позволяет назначать роли пользователям — для этого используется отдельное разрешение.'
WHERE code = 'ROLE_ASSIGN_PERMISSION';

-- ===================== PERMISSION =====================
UPDATE permissions SET
    short_description = 'Просмотр справочника разрешений.',
    long_description = 'Позволяет просматривать каталог всех разрешений системы, их описание и категорию. Не позволяет изменять, создавать или удалять разрешения.'
WHERE code = 'PERMISSION_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых разрешений.',
    long_description = 'Позволяет создавать новые записи разрешений в системе. Используется при расширении функциональности платформы. Не позволяет изменять или удалять существующие разрешения.'
WHERE code = 'PERMISSION_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих разрешений.',
    long_description = 'Позволяет изменять свойства существующих разрешений. Не позволяет создавать новые разрешения или удалять существующие.'
WHERE code = 'PERMISSION_EDIT';

UPDATE permissions SET
    short_description = 'Удаление разрешений.',
    long_description = 'Позволяет удалять записи разрешений. Перед удалением необходимо убедиться, что разрешение не назначено ни одной роли. Действие необратимо.'
WHERE code = 'PERMISSION_DELETE';

UPDATE permissions SET
    short_description = 'Временное предоставление разрешений пользователям.',
    long_description = 'Позволяет выдавать пользователям временные разрешения, действующие в указанный период. Не позволяет отзывать разрешения — для этого используется отдельное разрешение.'
WHERE code = 'PERMISSION_GRANT';

UPDATE permissions SET
    short_description = 'Отзыв временных разрешений у пользователей.',
    long_description = 'Позволяет отменять ранее выданные временные разрешения. Не позволяет выдавать новые разрешения — для этого используется отдельное разрешение.'
WHERE code = 'PERMISSION_REVOKE';

-- ===================== AUDIT =====================
UPDATE permissions SET
    short_description = 'Просмотр журнала аудита.',
    long_description = 'Позволяет открывать журнал аудита и просматривать записи о действиях пользователей в системе. Не позволяет экспортировать данные или изменять записи журнала.'
WHERE code = 'AUDIT_VIEW';

UPDATE permissions SET
    short_description = 'Экспорт журнала аудита.',
    long_description = 'Позволяет выгружать записи журнала аудита в файл для анализа или передачи во внешние системы. Не позволяет изменять или удалять записи журнала.'
WHERE code = 'AUDIT_EXPORT';

-- ===================== SETTINGS =====================
UPDATE permissions SET
    short_description = 'Просмотр настроек системы.',
    long_description = 'Позволяет открывать раздел настроек и просматривать текущие параметры конфигурации платформы. Не позволяет изменять настройки.'
WHERE code = 'SETTINGS_VIEW';

UPDATE permissions SET
    short_description = 'Изменение настроек системы.',
    long_description = 'Позволяет изменять параметры конфигурации платформы: общие настройки, параметры уведомлений, интеграции. Не позволяет создавать или удалять настройки.'
WHERE code = 'SETTINGS_EDIT';

-- Deprecated SETTINGS_MANAGE
UPDATE permissions SET
    short_description = 'Управление настройками (устарело).',
    long_description = 'Устаревшее разрешение. Используйте SETTINGS_VIEW и SETTINGS_EDIT.'
WHERE code = 'SETTINGS_MANAGE';

-- ===================== SYSTEM_HEALTH =====================
UPDATE permissions SET
    short_description = 'Просмотр состояния здоровья системы.',
    long_description = 'Позволяет просматривать статус служб платформы: база данных, кэш, очереди, внешние интеграции. Не позволяет управлять состоянием служб.'
WHERE code = 'SYSTEM_HEALTH_VIEW';

-- ===================== SYSTEM_ADMIN =====================
UPDATE permissions SET
    short_description = 'Просмотр раздела системного администрирования.',
    long_description = 'Позволяет открывать раздел системного администрирования и просматривать его содержимое. Не предоставляет прав на изменение данных.'
WHERE code = 'SYSTEM_ADMIN_VIEW';

UPDATE permissions SET
    short_description = 'Создание учётных записей системных администраторов.',
    long_description = 'Позволяет создавать новые учётные записи системных администраторов. Не позволяет изменять или удалять существующие учётные записи.'
WHERE code = 'SYSTEM_ADMIN_CREATE';

UPDATE permissions SET
    short_description = 'Изменение данных системных администраторов.',
    long_description = 'Позволяет изменять данные учётных записей системных администраторов. Не позволяет создавать новых или удалять существующих.'
WHERE code = 'SYSTEM_ADMIN_EDIT';

UPDATE permissions SET
    short_description = 'Удаление учётных записей системных администраторов.',
    long_description = 'Позволяет удалять учётные записи системных администраторов. Действие необратимо.'
WHERE code = 'SYSTEM_ADMIN_DELETE';

UPDATE permissions SET
    short_description = 'Повторная отправка приглашения системному администратору.',
    long_description = 'Позволяет повторно отправить приглашение системному администратору, если первичное приглашение было утеряно или истекло. Не позволяет изменять данные администратора.'
WHERE code = 'SYSTEM_ADMIN_RESEND_INVITATION';

-- Also handle legacy code from V12 seed data
UPDATE permissions SET
    short_description = 'Повторная отправка приглашения системному администратору.',
    long_description = 'Позволяет повторно отправить приглашение системному администратору, если первичное приглашение было утеряно или истекло. Не позволяет изменять данные администратора.'
WHERE code = 'SYSTEM_ADMIN_INVITATION_RESEND';

-- ===================== ACCESS_RECOVERY =====================
UPDATE permissions SET
    short_description = 'Просмотр операций восстановления доступа.',
    long_description = 'Позволяет просматривать журнал операций восстановления доступа: сбросы паролей, разблокировки. Не позволяет выполнять операции восстановления.'
WHERE code = 'ACCESS_RECOVERY_VIEW';

UPDATE permissions SET
    short_description = 'Сброс пароля пользователя через восстановление доступа.',
    long_description = 'Позволяет выполнять массовый или точечный сброс паролей пользователей через механизм восстановления доступа. Используется при утрате доступа к учётным записям.'
WHERE code = 'ACCESS_RECOVERY_RESET_PASSWORD';

-- Deprecated ACCESS_RECOVERY_MANAGE
UPDATE permissions SET
    short_description = 'Управление восстановлением доступа (устарело).',
    long_description = 'Устаревшее разрешение. Используйте ACCESS_RECOVERY_VIEW и ACCESS_RECOVERY_RESET_PASSWORD.'
WHERE code = 'ACCESS_RECOVERY_MANAGE';

-- ===================== ORGANIZATION =====================
UPDATE permissions SET
    short_description = 'Просмотр списка организаций.',
    long_description = 'Позволяет открывать раздел организаций и просматривать информацию о школах, образовательных учреждениях и других организациях. Не позволяет изменять данные организаций.'
WHERE code = 'ORGANIZATION_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых организаций.',
    long_description = 'Позволяет создавать новые организации (школы, образовательные учреждения). Не позволяет изменять или удалять существующие организации.'
WHERE code = 'ORGANIZATION_CREATE';

UPDATE permissions SET
    short_description = 'Изменение данных организаций.',
    long_description = 'Позволяет изменять настройки и данные существующих организаций. Не позволяет создавать новые организации или удалять существующие.'
WHERE code = 'ORGANIZATION_EDIT';

UPDATE permissions SET
    short_description = 'Удаление организаций.',
    long_description = 'Позволяет удалять организации. Все связанные данные (учётные записи, курсы, оценки) также будут удалены. Действие необратимо.'
WHERE code = 'ORGANIZATION_DELETE';

-- ===================== MEMBERSHIP =====================
UPDATE permissions SET
    short_description = 'Просмотр участников организации.',
    long_description = 'Позволяет просматривать список участников организации и их роли. Не позволяет добавлять или удалять участников.'
WHERE code = 'MEMBERSHIP_VIEW';

UPDATE permissions SET
    short_description = 'Добавление участников в организацию.',
    long_description = 'Позволяет добавлять новых участников в организацию и назначать им роли. Не позволяет удалять участников или изменять их роли.'
WHERE code = 'MEMBERSHIP_CREATE';

UPDATE permissions SET
    short_description = 'Изменение ролей участников организации.',
    long_description = 'Позволяет изменять роли участников в организации. Не позволяет добавлять новых участников или удалять существующих.'
WHERE code = 'MEMBERSHIP_EDIT';

UPDATE permissions SET
    short_description = 'Удаление участников из организации.',
    long_description = 'Позволяет удалять участников из организации. Участник теряет доступ к ресурсам организации. Не позволяет добавлять участников.'
WHERE code = 'MEMBERSHIP_DELETE';

-- ===================== INVITATION =====================
UPDATE permissions SET
    short_description = 'Просмотр списка приглашений.',
    long_description = 'Позволяет просматривать список отправленных приглашений и их статус. Не позволяет отправлять новые приглашения или отменять существующие.'
WHERE code = 'INVITATION_VIEW';

UPDATE permissions SET
    short_description = 'Отправка приглашений пользователям.',
    long_description = 'Позволяет отправлять приглашения новым пользователям для регистрации в системе. Не позволяет отменять отправленные приглашения.'
WHERE code = 'INVITATION_CREATE';

UPDATE permissions SET
    short_description = 'Отмена приглашений.',
    long_description = 'Позволяет отменять ранее отправленные приглашения. Приглашённый пользователь не сможет зарегистрироваться по отменённому приглашению. Не позволяет отправлять новые приглашения.'
WHERE code = 'INVITATION_REVOKE';

-- ===================== PROFILES =====================
UPDATE permissions SET
    short_description = 'Просмотр профилей преподавателей.',
    long_description = 'Позволяет просматривать профили преподавателей: квалификацию, предметы, классы. Не позволяет изменять данные профилей.'
WHERE code = 'TEACHER_PROFILE_VIEW';

UPDATE permissions SET
    short_description = 'Изменение профилей преподавателей.',
    long_description = 'Позволяет изменять данные профилей преподавателей: квалификацию, предметы, классы. Не позволяет просматривать профили других преподавателей.'
WHERE code = 'TEACHER_PROFILE_EDIT';

UPDATE permissions SET
    short_description = 'Просмотр профилей обучающихся.',
    long_description = 'Позволяет просматривать профили обучающихся: класс, родители, успеваемость. Не позволяет изменять данные профилей.'
WHERE code = 'STUDENT_PROFILE_VIEW';

UPDATE permissions SET
    short_description = 'Изменение профилей обучающихся.',
    long_description = 'Позволяет изменять данные профилей обучающихся: класс, контактную информацию. Не позволяет просматривать профили других обучающихся.'
WHERE code = 'STUDENT_PROFILE_EDIT';

UPDATE permissions SET
    short_description = 'Просмотр профилей родителей.',
    long_description = 'Позволяет просматривать профили родителей: связанные учётные записи детей, контактную информацию. Не позволяет изменять данные профилей.'
WHERE code = 'PARENT_PROFILE_VIEW';

UPDATE permissions SET
    short_description = 'Изменение профилей родителей.',
    long_description = 'Позволяет изменять данные профилей родителей: контактную информацию. Не позволяет просматривать профили других родителей.'
WHERE code = 'PARENT_PROFILE_EDIT';

-- ===================== ONBOARDING =====================
UPDATE permissions SET
    short_description = 'Просмотр процесса онбординга.',
    long_description = 'Позволяет просматривать текущий этап онбординга и его прогресс. Не позволяет отвечать на вопросы или изменять настройки.'
WHERE code = 'ONBOARDING_VIEW';

UPDATE permissions SET
    short_description = 'Ответы на вопросы онбординга.',
    long_description = 'Позволяет отвечать на вопросы онбординга и проходить первичную настройку платформы. Не позволяет изменять уже данные ответы.'
WHERE code = 'ONBOARDING_ANSWER';

-- ===================== DICTIONARY: SUBJECT =====================
UPDATE permissions SET
    short_description = 'Просмотр списка учебных предметов.',
    long_description = 'Позволяет просматривать справочник учебных предметов: математика, русский язык и другие. Не позволяет изменять, добавлять или удалять предметы.'
WHERE code = 'SUBJECT_VIEW';

UPDATE permissions SET
    short_description = 'Управление учебными предметами.',
    long_description = 'Позволяет создавать, изменять и удалять учебные предметы. Не позволяет управлять типами предметов или тегами — для этого используются отдельные разрешения.'
WHERE code = 'SUBJECT_MANAGE';

-- ===================== DICTIONARY: SUBJECT_TYPE =====================
UPDATE permissions SET
    short_description = 'Просмотр списка типов предметов.',
    long_description = 'Позволяет просматривать справочник типов предметов (основной, дополнительный, факультатив). Не позволяет изменять, добавлять или удалять типы.'
WHERE code = 'SUBJECT_TYPE_VIEW';

UPDATE permissions SET
    short_description = 'Управление типами предметов.',
    long_description = 'Позволяет создавать, изменять и удалять типы предметов. Не позволяет управлять самими предметами — для этого используется отдельное разрешение.'
WHERE code = 'SUBJECT_TYPE_MANAGE';

-- ===================== DICTIONARY: TAG =====================
UPDATE permissions SET
    short_description = 'Просмотр списка тегов.',
    long_description = 'Позволяет просматривать справочник тегов, используемых для классификации учебных материалов. Не позволяет изменять, добавлять или удалять теги.'
WHERE code = 'TAG_VIEW';

UPDATE permissions SET
    short_description = 'Управление тегами.',
    long_description = 'Позволяет создавать, изменять и удалять теги для классификации учебных материалов. Не позволяет изменять предметы или другие справочники.'
WHERE code = 'TAG_MANAGE';

-- ===================== DICTIONARY: GRADE_SCALE =====================
UPDATE permissions SET
    short_description = 'Просмотр шкал оценивания.',
    long_description = 'Позволяет просматривать справочник шкал оценивания (5-балльная, 100-балльная и другие). Не позволяет изменять, добавлять или удалять шкалы.'
WHERE code = 'GRADE_SCALE_VIEW';

UPDATE permissions SET
    short_description = 'Управление шкалами оценивания.',
    long_description = 'Позволяет создавать, изменять и удалять шкалы оценивания. Не позволяет управлять значениями оценок или правилами — для этого используются отдельные разрешения.'
WHERE code = 'GRADE_SCALE_MANAGE';

-- ===================== DICTIONARY: GRADE_VALUE =====================
UPDATE permissions SET
    short_description = 'Просмотр значений оценок.',
    long_description = 'Позволяет просматривать справочник значений оценок в рамках шкал (отлично, хорошо, удовлетворительно). Не позволяет изменять значения.'
WHERE code = 'GRADE_VALUE_VIEW';

UPDATE permissions SET
    short_description = 'Управление значениями оценок.',
    long_description = 'Позволяет создавать, изменять и удалять значения оценок в рамках шкал оценивания. Не позволяет изменять сами шкалы.'
WHERE code = 'GRADE_VALUE_MANAGE';

-- ===================== DICTIONARY: GRADE_RULE =====================
UPDATE permissions SET
    short_description = 'Просмотр правил оценивания.',
    long_description = 'Позволяет просматривать справочник правил пересчёта и округления оценок. Не позволяет изменять правила.'
WHERE code = 'GRADE_RULE_VIEW';

UPDATE permissions SET
    short_description = 'Управление правилами оценивания.',
    long_description = 'Позволяет создавать, изменять и удалять правила пересчёта и округления оценок. Не позволяет управлять шкалами или значениями оценок.'
WHERE code = 'GRADE_RULE_MANAGE';

-- ===================== DICTIONARY: GRADE_LEVEL =====================
UPDATE permissions SET
    short_description = 'Просмотр списка классов (уровней обучения).',
    long_description = 'Позволяет просматривать справочник классов (1–11). Не позволяет изменять, добавлять или удалять классы.'
WHERE code = 'GRADE_LEVEL_VIEW';

UPDATE permissions SET
    short_description = 'Управление классами (уровнями обучения).',
    long_description = 'Позволяет создавать, изменять и удалять классы (уровни обучения). Не позволяет управлять буквами классов или шаблонами — для этого используются отдельные разрешения.'
WHERE code = 'GRADE_LEVEL_MANAGE';

-- ===================== DICTIONARY: CLASS_TEMPLATE =====================
UPDATE permissions SET
    short_description = 'Просмотр шаблонов классов.',
    long_description = 'Позволяет просматривать справочник шаблонов классов (формы обучения, параллели). Не позволяет изменять шаблоны.'
WHERE code = 'CLASS_TEMPLATE_VIEW';

UPDATE permissions SET
    short_description = 'Управление шаблонами классов.',
    long_description = 'Позволяет создавать, изменять и удалять шаблоны классов. Не позволяет управлять буквами классов или самими классами.'
WHERE code = 'CLASS_TEMPLATE_MANAGE';

-- ===================== DICTIONARY: CLASS_LETTER =====================
UPDATE permissions SET
    short_description = 'Просмотр списка букв классов.',
    long_description = 'Позволяет просматривать справочник буквенных обозначений классов (А, Б, В и т.д.). Не позволяет изменять буквы.'
WHERE code = 'CLASS_LETTER_VIEW';

UPDATE permissions SET
    short_description = 'Управление буквами классов.',
    long_description = 'Позволяет создавать, изменять и удалять буквенные обозначения классов. Не позволяет управлять шаблонами классов или самими классами.'
WHERE code = 'CLASS_LETTER_MANAGE';

-- ===================== DICTIONARY: SCHOOL =====================
UPDATE permissions SET
    short_description = 'Просмотр списка школ.',
    long_description = 'Позволяет просматривать справочник школ и образовательных учреждений. Не позволяет изменять, добавлять или удалять школы.'
WHERE code = 'SCHOOL_VIEW';

UPDATE permissions SET
    short_description = 'Управление школами.',
    long_description = 'Позволяет создавать, изменять и удалять школы и образовательные учреждения. Не позволяет управлять классами школ — для этого используется SCHOOL_CLASS_MANAGE.'
WHERE code = 'SCHOOL_MANAGE';

-- Deprecated SCHOOL CRUD
UPDATE permissions SET
    short_description = 'Создание школ (устарело).',
    long_description = 'Устаревшее разрешение. Используйте SCHOOL_MANAGE.'
WHERE code = 'SCHOOL_CREATE';

UPDATE permissions SET
    short_description = 'Изменение школ (устарело).',
    long_description = 'Устаревшее разрешение. Используйте SCHOOL_MANAGE.'
WHERE code = 'SCHOOL_EDIT';

UPDATE permissions SET
    short_description = 'Удаление школ (устарело).',
    long_description = 'Устаревшее разрешение. Используйте SCHOOL_MANAGE.'
WHERE code = 'SCHOOL_DELETE';

-- ===================== DICTIONARY: SCHOOL_CLASS =====================
UPDATE permissions SET
    short_description = 'Просмотр списка классов школы.',
    long_description = 'Позволяет просматривать справочник классов школы: номер, буква, параллель. Не позволяет изменять, добавлять или удалять классы.'
WHERE code = 'SCHOOL_CLASS_VIEW';

UPDATE permissions SET
    short_description = 'Управление классами школы.',
    long_description = 'Позволяет создавать, изменять и удалять классы школы: номер, буква, параллель. Не позволяет управлять шаблонами классов или буквами.'
WHERE code = 'SCHOOL_CLASS_MANAGE';

-- Deprecated SCHOOL_CLASS CRUD
UPDATE permissions SET
    short_description = 'Создание классов школы (устарело).',
    long_description = 'Устаревшее разрешение. Используйте SCHOOL_CLASS_MANAGE.'
WHERE code = 'SCHOOL_CLASS_CREATE';

UPDATE permissions SET
    short_description = 'Изменение классов школы (устарело).',
    long_description = 'Устаревшее разрешение. Используйте SCHOOL_CLASS_MANAGE.'
WHERE code = 'SCHOOL_CLASS_EDIT';

UPDATE permissions SET
    short_description = 'Удаление классов школы (устарело).',
    long_description = 'Устаревшее разрешение. Используйте SCHOOL_CLASS_MANAGE.'
WHERE code = 'SCHOOL_CLASS_DELETE';

-- ===================== COURSE =====================
UPDATE permissions SET
    short_description = 'Просмотр списка курсов.',
    long_description = 'Позволяет просматривать список учебных курсов и их содержимое. Не позволяет изменять, добавлять или удалять курсы.'
WHERE code = 'COURSE_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых курсов.',
    long_description = 'Позволяет создавать новые учебные курсы. Не позволяет изменять или удалять существующие курсы.'
WHERE code = 'COURSE_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих курсов.',
    long_description = 'Позволяет изменять настройки и содержание существующих курсов. Не позволяет создавать новые курсы или удалять существующие.'
WHERE code = 'COURSE_EDIT';

UPDATE permissions SET
    short_description = 'Удаление курсов.',
    long_description = 'Позволяет удалять учебные курсы. Все связанные материалы и оценки также будут удалены. Действие необратимо.'
WHERE code = 'COURSE_DELETE';

-- ===================== STUDENT_GRADE =====================
UPDATE permissions SET
    short_description = 'Просмотр оценок обучающихся.',
    long_description = 'Позволяет просматривать оценки обучающихся: текущие, архивные, в ожидании подтверждения. Не позволяет изменять, создавать или удалять оценки.'
WHERE code = 'STUDENT_GRADE_VIEW';

UPDATE permissions SET
    short_description = 'Создание оценок обучающихся.',
    long_description = 'Позволяет выставлять новые оценки обучающимся. Не позволяет изменять или удалять существующие оценки.'
WHERE code = 'STUDENT_GRADE_CREATE';

UPDATE permissions SET
    short_description = 'Изменение оценок обучающихся.',
    long_description = 'Позволяет изменять выставленные оценки обучающихся. Не позволяет создавать новые оценки или удалять существующие.'
WHERE code = 'STUDENT_GRADE_EDIT';

UPDATE permissions SET
    short_description = 'Подтверждение оценок обучающихся.',
    long_description = 'Позволяет подтверждать оценки, находящиеся в статусе «ожидает подтверждения». После подтверждения оценка становится окончательной.'
WHERE code = 'STUDENT_GRADE_APPROVE';

UPDATE permissions SET
    short_description = 'Отклонение оценок обучающихся.',
    long_description = 'Позволяет отклонять оценки, находящиеся в статусе «ожидает подтверждения». Оценка возвращается на доработку преподавателю.'
WHERE code = 'STUDENT_GRADE_REJECT';

-- Deprecated GRADE CRUD
UPDATE permissions SET
    short_description = 'Просмотр оценок (устарело).',
    long_description = 'Устаревшее разрешение. Используйте STUDENT_GRADE_VIEW.'
WHERE code = 'GRADE_VIEW';

UPDATE permissions SET
    short_description = 'Создание оценок (устарело).',
    long_description = 'Устаревшее разрешение. Используйте STUDENT_GRADE_CREATE.'
WHERE code = 'GRADE_CREATE';

UPDATE permissions SET
    short_description = 'Изменение оценок (устарело).',
    long_description = 'Устаревшее разрешение. Используйте STUDENT_GRADE_EDIT.'
WHERE code = 'GRADE_EDIT';

UPDATE permissions SET
    short_description = 'Подтверждение оценок (устарело).',
    long_description = 'Устаревшее разрешение. Используйте STUDENT_GRADE_APPROVE.'
WHERE code = 'GRADE_APPROVE';

UPDATE permissions SET
    short_description = 'Отклонение оценок (устарело).',
    long_description = 'Устаревшее разрешение. Используйте STUDENT_GRADE_REJECT.'
WHERE code = 'GRADE_REJECT';

-- ===================== TOPIC =====================
UPDATE permissions SET
    short_description = 'Просмотр списка тем.',
    long_description = 'Позволяет просматривать учебные темы и их содержимое. Не позволяет изменять, добавлять или удалять темы.'
WHERE code = 'TOPIC_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых тем.',
    long_description = 'Позволяет создавать новые учебные темы. Не позволяет изменять или удалять существующие темы.'
WHERE code = 'TOPIC_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих тем.',
    long_description = 'Позволяет изменять содержание и настройки существующих тем. Не позволяет создавать новые темы или удалять существующие.'
WHERE code = 'TOPIC_EDIT';

UPDATE permissions SET
    short_description = 'Удаление тем.',
    long_description = 'Позволяет удалять учебные темы. Все связанные материалы также будут удалены. Действие необратимо.'
WHERE code = 'TOPIC_DELETE';

UPDATE permissions SET
    short_description = 'Публикация тем для обучающихся.',
    long_description = 'Позволяет публиковать черновики тем, делая их доступными для обучающихся. Не позволяет возвращать темы в черновик.'
WHERE code = 'TOPIC_PUBLISH';

UPDATE permissions SET
    short_description = 'Архивация тем.',
    long_description = 'Позволяет переводить опубликованные темы в архив. Тема становится недоступной для обучающихся. Не позволяет восстанавливать темы из архива.'
WHERE code = 'TOPIC_ARCHIVE';

UPDATE permissions SET
    short_description = 'Восстановление тем из архива.',
    long_description = 'Позволяет восстанавливать ранее заархивированные темы. Тема возвращается в опубликованное состояние. Не позволяет архивировать темы.'
WHERE code = 'TOPIC_RESTORE';

-- ===================== CHAPTER =====================
UPDATE permissions SET
    short_description = 'Просмотр списка глав.',
    long_description = 'Позволяет просматривать главы учебных тем и их содержимое. Не позволяет изменять, добавлять или удалять главы.'
WHERE code = 'CHAPTER_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых глав.',
    long_description = 'Позволяет создавать новые главы в рамках учебных тем. Не позволяет изменять или удалять существующие главы.'
WHERE code = 'CHAPTER_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих глав.',
    long_description = 'Позволяет изменять содержание и настройки существующих глав. Не позволяет создавать новые главы или удалять существующие.'
WHERE code = 'CHAPTER_EDIT';

UPDATE permissions SET
    short_description = 'Удаление глав.',
    long_description = 'Позволяет удалять главы. Все связанные материалы также будут удалены. Действие необратимо.'
WHERE code = 'CHAPTER_DELETE';

UPDATE permissions SET
    short_description = 'Публикация глав для обучающихся.',
    long_description = 'Позволяет публиковать черновики глав, делая их доступными для обучающихся. Не позволяет возвращать главы в черновик.'
WHERE code = 'CHAPTER_PUBLISH';

UPDATE permissions SET
    short_description = 'Архивация глав.',
    long_description = 'Позволяет переводить опубликованные главы в архив. Глава становится недоступной для обучающихся. Не позволяет восстанавливать главы из архива.'
WHERE code = 'CHAPTER_ARCHIVE';

UPDATE permissions SET
    short_description = 'Восстановление глав из архива.',
    long_description = 'Позволяет восстанавливать ранее заархивированные главы. Глава возвращается в опубликованное состояние. Не позволяет архивировать главы.'
WHERE code = 'CHAPTER_RESTORE';

-- ===================== LESSON =====================
UPDATE permissions SET
    short_description = 'Просмотр списка уроков.',
    long_description = 'Позволяет просматривать уроки и их содержимое. Не позволяет изменять, добавлять или удалять уроки.'
WHERE code = 'LESSON_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых уроков.',
    long_description = 'Позволяет создавать новые уроки в рамках глав. Не позволяет изменять или удалять существующие уроки.'
WHERE code = 'LESSON_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих уроков.',
    long_description = 'Позволяет изменять содержание и настройки существующих уроков. Не позволяет создавать новые уроки или удалять существующие.'
WHERE code = 'LESSON_EDIT';

UPDATE permissions SET
    short_description = 'Удаление уроков.',
    long_description = 'Позволяет удалять уроки. Все связанные материалы также будут удалены. Действие необратимо.'
WHERE code = 'LESSON_DELETE';

UPDATE permissions SET
    short_description = 'Публикация уроков для обучающихся.',
    long_description = 'Позволяет публиковать черновики уроков, делая их доступными для обучающихся. Не позволяет возвращать уроки в черновик.'
WHERE code = 'LESSON_PUBLISH';

UPDATE permissions SET
    short_description = 'Архивация уроков.',
    long_description = 'Позволяет переводить опубликованные уроки в архив. Урок становится недоступным для обучающихся. Не позволяет восстанавливать уроки из архива.'
WHERE code = 'LESSON_ARCHIVE';

UPDATE permissions SET
    short_description = 'Восстановление уроков из архива.',
    long_description = 'Позволяет восстанавливать ранее заархивированные уроки. Урок возвращается в опубликованное состояние. Не позволяет архивировать уроки.'
WHERE code = 'LESSON_RESTORE';

-- ===================== ACTIVITY =====================
UPDATE permissions SET
    short_description = 'Просмотр списка активностей.',
    long_description = 'Позволяет просматривать учебные активности (задания, упражнения) и их содержимое. Не позволяет изменять, добавлять или удалять активности.'
WHERE code = 'ACTIVITY_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых активностей.',
    long_description = 'Позволяет создавать новые учебные активности (задания, упражнения). Не позволяет изменять или удалять существующие активности.'
WHERE code = 'ACTIVITY_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих активностей.',
    long_description = 'Позволяет изменять содержание и настройки существующих активностей. Не позволяет создавать новые активности или удалять существующие.'
WHERE code = 'ACTIVITY_EDIT';

UPDATE permissions SET
    short_description = 'Удаление активностей.',
    long_description = 'Позволяет удалять учебные активности. Все связанные данные также будут удалены. Действие необратимо.'
WHERE code = 'ACTIVITY_DELETE';

UPDATE permissions SET
    short_description = 'Публикация активностей для обучающихся.',
    long_description = 'Позволяет публиковать черновики активностей, делая их доступными для обучающихся. Не позволяет возвращать активности в черновик.'
WHERE code = 'ACTIVITY_PUBLISH';

UPDATE permissions SET
    short_description = 'Архивация активностей.',
    long_description = 'Позволяет переводить опубликованные активности в архив. Активность становится недоступной для обучающихся. Не позволяет восстанавливать активности из архива.'
WHERE code = 'ACTIVITY_ARCHIVE';

UPDATE permissions SET
    short_description = 'Восстановление активностей из архива.',
    long_description = 'Позволяет восстанавливать ранее заархивированные активности. Активность возвращается в опубликованное состояние. Не позволяет архивировать активности.'
WHERE code = 'ACTIVITY_RESTORE';

-- ===================== QUIZ =====================
UPDATE permissions SET
    short_description = 'Просмотр списка тестов.',
    long_description = 'Позволяет просматривать тесты и их содержимое. Не позволяет изменять, добавлять или удалять тесты.'
WHERE code = 'QUIZ_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых тестов.',
    long_description = 'Позволяет создавать новые тесты. Не позволяет изменять или удалять существующие тесты.'
WHERE code = 'QUIZ_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих тестов.',
    long_description = 'Позволяет изменять содержание и настройки существующих тестов. Не позволяет создавать новые тесты или удалять существующие.'
WHERE code = 'QUIZ_EDIT';

UPDATE permissions SET
    short_description = 'Удаление тестов.',
    long_description = 'Позволяет удалять тесты. Все связанные вопросы и результаты также будут удалены. Действие необратимо.'
WHERE code = 'QUIZ_DELETE';

UPDATE permissions SET
    short_description = 'Публикация тестов для обучающихся.',
    long_description = 'Позволяет публиковать черновики тестов, делая их доступными для обучающихся. Не позволяет возвращать тесты в черновик.'
WHERE code = 'QUIZ_PUBLISH';

UPDATE permissions SET
    short_description = 'Архивация тестов.',
    long_description = 'Позволяет переводить опубликованные тесты в архив. Тест становится недоступным для обучающихся. Не позволяет восстанавливать тесты из архива.'
WHERE code = 'QUIZ_ARCHIVE';

UPDATE permissions SET
    short_description = 'Отправка тестов на проверку.',
    long_description = 'Позволяет отправлять тесты на проверку перед публикацией. Не позволяет публиковать тесты напрямую.'
WHERE code = 'QUIZ_REVIEW';

UPDATE permissions SET
    short_description = 'Назначение тестов обучающимся.',
    long_description = 'Позволяет назначать тесты конкретным обучающимся или группам. Не позволяет изменять содержание тестов.'
WHERE code = 'QUIZ_ASSIGN';

UPDATE permissions SET
    short_description = 'Прохождение тестов обучающимися.',
    long_description = 'Позволяет обучающимся проходить назначенные тесты и отправлять ответы. Не позволяет изменять результаты тестов.'
WHERE code = 'QUIZ_ATTEMPT';

UPDATE permissions SET
    short_description = 'Восстановление тестов из архива.',
    long_description = 'Позволяет восстанавливать ранее заархивированные тесты. Тест возвращается в опубликованное состояние. Не позволяет архивировать тесты.'
WHERE code = 'QUIZ_RESTORE';

-- ===================== QUESTION =====================
UPDATE permissions SET
    short_description = 'Просмотр списка вопросов.',
    long_description = 'Позволяет просматривать вопросы тестов и их содержимое. Не позволяет изменять, добавлять или удалять вопросы.'
WHERE code = 'QUESTION_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых вопросов.',
    long_description = 'Позволяет создавать новые вопросы для тестов. Не позволяет изменять или удалять существующие вопросы.'
WHERE code = 'QUESTION_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих вопросов.',
    long_description = 'Позволяет изменять содержание и настройки существующих вопросов. Не позволяет создавать новые вопросы или удалять существующие.'
WHERE code = 'QUESTION_EDIT';

UPDATE permissions SET
    short_description = 'Удаление вопросов.',
    long_description = 'Позволяет удалять вопросы из тестов. Все связанные ответы и результаты также будут удалены. Действие необратимо.'
WHERE code = 'QUESTION_DELETE';

UPDATE permissions SET
    short_description = 'Публикация вопросов.',
    long_description = 'Позволяет публиковать черновики вопросов, делая их доступными для использования в тестах. Не позволяет возвращать вопросы в черновик.'
WHERE code = 'QUESTION_PUBLISH';

UPDATE permissions SET
    short_description = 'Архивация вопросов.',
    long_description = 'Позволяет переводить опубликованные вопросы в архив. Вопрос становится недоступным для использования в тестах. Не позволяет восстанавливать вопросы из архива.'
WHERE code = 'QUESTION_ARCHIVE';

UPDATE permissions SET
    short_description = 'Отправка вопросов на проверку.',
    long_description = 'Позволяет отправлять вопросы на проверку перед публикацией. Не позволяет публиковать вопросы напрямую.'
WHERE code = 'QUESTION_REVIEW';

UPDATE permissions SET
    short_description = 'Ответы на вопросы тестов.',
    long_description = 'Позволяет обучающимся отвечать на вопросы тестов и отправлять свои ответы. Не позволяет изменять ответы других участников.'
WHERE code = 'QUESTION_ANSWER';

UPDATE permissions SET
    short_description = 'Восстановление вопросов из архива.',
    long_description = 'Позволяет восстанавливать ранее заархивированные вопросы. Вопрос возвращается в опубликованное состояние. Не позволяет архивировать вопросы.'
WHERE code = 'QUESTION_RESTORE';

-- ===================== PROGRAM =====================
UPDATE permissions SET
    short_description = 'Просмотр списка учебных программ.',
    long_description = 'Позволяет просматривать учебные программы и их структуру. Не позволяет изменять, добавлять или удалять программы.'
WHERE code = 'PROGRAM_VIEW';

UPDATE permissions SET
    short_description = 'Создание новых учебных программ.',
    long_description = 'Позволяет создавать новые учебные программы. Не позволяет изменять или удалять существующие программы.'
WHERE code = 'PROGRAM_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующих учебных программ.',
    long_description = 'Позволяет изменять настройки и содержание существующих учебных программ. Не позволяет создавать новые программы или удалять существующие.'
WHERE code = 'PROGRAM_EDIT';

UPDATE permissions SET
    short_description = 'Удаление учебных программ.',
    long_description = 'Позволяет удалять учебные программы. Все связанные данные (курсы, оценки) также будут удалены. Действие необратимо.'
WHERE code = 'PROGRAM_DELETE';

UPDATE permissions SET
    short_description = 'Активация учебных программ.',
    long_description = 'Позволяет активировать неактивные учебные программы, делая их доступными для использования. Не позволяет деактивировать программы.'
WHERE code = 'PROGRAM_ACTIVATE';

UPDATE permissions SET
    short_description = 'Деактивация учебных программ.',
    long_description = 'Позволяет деактивировать учебные программы, прекращая их использование. Не позволяет активировать программы.'
WHERE code = 'PROGRAM_DEACTIVATE';

-- ===================== CURRICULUM =====================
UPDATE permissions SET
    short_description = 'Просмотр учебного плана.',
    long_description = 'Позволяет просматривать структуру учебного плана: предметы, часы, распределение по классам. Не позволяет изменять учебный план.'
WHERE code = 'CURRICULUM_VIEW';

UPDATE permissions SET
    short_description = 'Создание нового учебного плана.',
    long_description = 'Позволяет создавать новые учебные планы. Не позволяет изменять или удалять существующие планы.'
WHERE code = 'CURRICULUM_CREATE';

UPDATE permissions SET
    short_description = 'Изменение существующего учебного плана.',
    long_description = 'Позволяет изменять структуру и содержание существующего учебного плана. Не позволяет создавать новые планы или удалять существующие.'
WHERE code = 'CURRICULUM_EDIT';

UPDATE permissions SET
    short_description = 'Публикация учебного плана.',
    long_description = 'Позволяет публиковать черновики учебных планов, делая их доступными для использования. Не позволяет возвращать планы в черновик.'
WHERE code = 'CURRICULUM_PUBLISH';

UPDATE permissions SET
    short_description = 'Архивация учебного плана.',
    long_description = 'Позволяет переводить опубликованные учебные планы в архив. План становится недоступным для использования. Не позволяет восстанавливать планы из архива.'
WHERE code = 'CURRICULUM_ARCHIVE';

UPDATE permissions SET
    short_description = 'Восстановление учебного плана из архива.',
    long_description = 'Позволяет восстанавливать ранее заархивированные учебные планы. План возвращается в опубликованное состояние. Не позволяет архивировать планы.'
WHERE code = 'CURRICULUM_RESTORE';

-- Deprecated GRADE_SUBJECT CRUD
UPDATE permissions SET
    short_description = 'Просмотр предметов по классам (устарело).',
    long_description = 'Устаревшее разрешение. Используйте CURRICULUM_GRADE_SUBJECT_VIEW.'
WHERE code = 'GRADE_SUBJECT_VIEW';

UPDATE permissions SET
    short_description = 'Создание предметов по классам (устарело).',
    long_description = 'Устаревшее разрешение. Используйте CURRICULUM_GRADE_SUBJECT_CREATE.'
WHERE code = 'GRADE_SUBJECT_CREATE';

UPDATE permissions SET
    short_description = 'Изменение предметов по классам (устарело).',
    long_description = 'Устаревшее разрешение. Используйте CURRICULUM_GRADE_SUBJECT_EDIT.'
WHERE code = 'GRADE_SUBJECT_EDIT';

UPDATE permissions SET
    short_description = 'Удаление предметов по классам (устарело).',
    long_description = 'Устаревшее разрешение. Используйте CURRICULUM_GRADE_SUBJECT_DELETE.'
WHERE code = 'GRADE_SUBJECT_DELETE';

UPDATE permissions SET
    short_description = 'Публикация предметов по классам (устарело).',
    long_description = 'Устаревшее разрешение. Используйте CURRICULUM_GRADE_SUBJECT_ACTIVATE.'
WHERE code = 'GRADE_SUBJECT_PUBLISH';

UPDATE permissions SET
    short_description = 'Архивация предметов по классам (устарело).',
    long_description = 'Устаревшее разрешение. Используйте CURRICULUM_GRADE_SUBJECT_DEACTIVATE.'
WHERE code = 'GRADE_SUBJECT_ARCHIVE';

UPDATE permissions SET
    short_description = 'Восстановление предметов по классам (устарело).',
    long_description = 'Устаревшее разрешение. Используйте CURRICULUM_GRADE_SUBJECT_ACTIVATE.'
WHERE code = 'GRADE_SUBJECT_RESTORE';

-- ===================== PROGRAM_CURRICULUM =====================
UPDATE permissions SET
    short_description = 'Просмотр версий учебных планов программ.',
    long_description = 'Позволяет просматривать версии учебных планов, привязанных к программам. Не позволяет изменять версии.'
WHERE code = 'PROGRAM_CURRICULUM_VIEW';

UPDATE permissions SET
    short_description = 'Создание версий учебных планов.',
    long_description = 'Позволяет создавать новые версии учебных планов для программ. Не позволяет изменять или удалять существующие версии.'
WHERE code = 'PROGRAM_CURRICULUM_CREATE';

UPDATE permissions SET
    short_description = 'Изменение версий учебных планов.',
    long_description = 'Позволяет изменять содержание существующих версий учебных планов. Не позволяет создавать новые версии или удалять существующие.'
WHERE code = 'PROGRAM_CURRICULUM_EDIT';

UPDATE permissions SET
    short_description = 'Удаление версий учебных планов.',
    long_description = 'Позволяет удалять версии учебных планов. Действие необратимо.'
WHERE code = 'PROGRAM_CURRICULUM_DELETE';

UPDATE permissions SET
    short_description = 'Активация версий учебных планов.',
    long_description = 'Позволяет активировать неактивные версии учебных планов. Не позволяет деактивировать версии.'
WHERE code = 'PROGRAM_CURRICULUM_ACTIVATE';

UPDATE permissions SET
    short_description = 'Деактивация версий учебных планов.',
    long_description = 'Позволяет деактивировать версии учебных планов. Не позволяет активировать версии.'
WHERE code = 'PROGRAM_CURRICULUM_DEACTIVATE';

UPDATE permissions SET
    short_description = 'Архивация версий учебных планов.',
    long_description = 'Позволяет переводить версии учебных планов в архив. Не позволяет восстанавливать версии из архива.'
WHERE code = 'PROGRAM_CURRICULUM_ARCHIVE';

UPDATE permissions SET
    short_description = 'Восстановление версий учебных планов из архива.',
    long_description = 'Позволяет восстанавливать ранее заархивированные версии учебных планов. Не позволяет архивировать версии.'
WHERE code = 'PROGRAM_CURRICULUM_RESTORE';

-- ===================== CURRICULUM_GRADE_SUBJECT =====================
UPDATE permissions SET
    short_description = 'Просмотр предметов в учебном плане по классам.',
    long_description = 'Позволяет просматривать распределение предметов по классам в рамках учебного плана. Не позволяет изменять распределение.'
WHERE code = 'CURRICULUM_GRADE_SUBJECT_VIEW';

UPDATE permissions SET
    short_description = 'Добавление предметов в учебный план по классам.',
    long_description = 'Позволяет добавлять предметы в учебный план для конкретных классов. Не позволяет удалять предметы из плана.'
WHERE code = 'CURRICULUM_GRADE_SUBJECT_CREATE';

UPDATE permissions SET
    short_description = 'Изменение предметов в учебном плане по классам.',
    long_description = 'Позволяет изменять параметры предметов в учебном плане (часы, тип изучения). Не позволяет добавлять или удалять предметы.'
WHERE code = 'CURRICULUM_GRADE_SUBJECT_EDIT';

UPDATE permissions SET
    short_description = 'Удаление предметов из учебного плана по классам.',
    long_description = 'Позволяет удалять предметы из учебного плана для конкретных классов. Действие необратимо.'
WHERE code = 'CURRICULUM_GRADE_SUBJECT_DELETE';

UPDATE permissions SET
    short_description = 'Активация предметов в учебном плане.',
    long_description = 'Позволяет активировать неактивные предметы в учебном плане. Не позволяет деактивировать предметы.'
WHERE code = 'CURRICULUM_GRADE_SUBJECT_ACTIVATE';

UPDATE permissions SET
    short_description = 'Деактивация предметов в учебном плане.',
    long_description = 'Позволяет деактивировать предметы в учебном плане, прекращая их использование. Не позволяет активировать предметы.'
WHERE code = 'CURRICULUM_GRADE_SUBJECT_DEACTIVATE';

-- ===================== TOPIC_PROPOSAL =====================
UPDATE permissions SET
    short_description = 'Просмотр предложений тем.',
    long_description = 'Позволяет просматривать предложения новых тем от преподавателей. Не позволяет создавать предложения или модерировать их.'
WHERE code = 'TOPIC_PROPOSAL_VIEW';

UPDATE permissions SET
    short_description = 'Создание предложений новых тем.',
    long_description = 'Позволяет преподавателям предлагать новые темы для добавления в учебный план. Не позволяет модерировать предложения.'
WHERE code = 'TOPIC_PROPOSAL_CREATE';

UPDATE permissions SET
    short_description = 'Модерация предложений тем.',
    long_description = 'Позволяет одобрять или отклонять предложения новых тем. Не позволяет создавать собственные предложения.'
WHERE code = 'TOPIC_PROPOSAL_MODERATE';

-- ===================== DELEGATION_RULE =====================
UPDATE permissions SET
    short_description = 'Просмотр правил делегирования разрешений.',
    long_description = 'Позволяет просматривать правила делегирования разрешений: кто и кому может делегировать доступ. Не позволяет изменять правила.'
WHERE code = 'DELEGATION_RULE_VIEW';

UPDATE permissions SET
    short_description = 'Создание правил делегирования разрешений.',
    long_description = 'Позволяет создавать новые правила делегирования разрешений. Не позволяет изменять или удалять существующие правила.'
WHERE code = 'DELEGATION_RULE_CREATE';

UPDATE permissions SET
    short_description = 'Изменение правил делегирования разрешений.',
    long_description = 'Позволяет изменять параметры существующих правил делегирования. Не позволяет создавать новые правила или удалять существующие.'
WHERE code = 'DELEGATION_RULE_EDIT';

UPDATE permissions SET
    short_description = 'Удаление правил делегирования разрешений.',
    long_description = 'Позволяет удалять правила делегирования разрешений. Действие необратимо.'
WHERE code = 'DELEGATION_RULE_DELETE';

-- ===================== WORKSPACE =====================
UPDATE permissions SET
    short_description = 'Доступ к рабочему пространству системного администратора.',
    long_description = 'Позволяет открывать и использовать рабочее пространство системного администрирования. Без этого разрешения раздел системного администрирования недоступен в интерфейсе.'
WHERE code = 'SYSTEM_WORKSPACE_ACCESS';

UPDATE permissions SET
    short_description = 'Доступ к рабочему пространству администратора.',
    long_description = 'Позволяет открывать и использовать рабочее пространство администрирования. Без этого разрешения раздел администрирования недоступен в интерфейсе.'
WHERE code = 'ADMIN_WORKSPACE_ACCESS';

UPDATE permissions SET
    short_description = 'Доступ к рабочему пространству контент-менеджера.',
    long_description = 'Позволяет открывать и использовать рабочее пространство управления контентом. Без этого разрешения раздел контента недоступен в интерфейсе.'
WHERE code = 'CONTENT_WORKSPACE_ACCESS';

UPDATE permissions SET
    short_description = 'Доступ к рабочему пространству преподавателя.',
    long_description = 'Позволяет открывать и использовать рабочее пространство преподавателя. Без этого разрешения раздел преподавателя недоступен в интерфейсе.'
WHERE code = 'TEACHER_WORKSPACE_ACCESS';

UPDATE permissions SET
    short_description = 'Доступ к рабочему пространству обучающегося.',
    long_description = 'Позволяет открывать и использовать рабочее пространство обучающегося. Без этого разрешения раздел обучающегося недоступен в интерфейсе.'
WHERE code = 'STUDENT_WORKSPACE_ACCESS';

UPDATE permissions SET
    short_description = 'Доступ к рабочему пространству родителя.',
    long_description = 'Позволяет открывать и использовать рабочее пространство родителя. Без этого разрешения раздел родителя недоступен в интерфейсе.'
WHERE code = 'PARENT_WORKSPACE_ACCESS';

-- ===================== GAMIFICATION =====================
UPDATE permissions SET
    short_description = 'Просмотр списка достижений.',
    long_description = 'Позволяет просматривать справочник достижений (медали, значки, звёзды). Не позволяет изменять, добавлять или удалять достижения.'
WHERE code = 'ACHIEVEMENT_VIEW';

UPDATE permissions SET
    short_description = 'Управление достижениями.',
    long_description = 'Позволяет создавать, изменять и удалять достижения. Не позволяет управлять наградами, званиями или правилами геймификации.'
WHERE code = 'ACHIEVEMENT_MANAGE';

UPDATE permissions SET
    short_description = 'Просмотр списка наград.',
    long_description = 'Позволяет просматривать справочник наград (баллы, бонусы, привилегии). Не позволяет изменять, добавлять или удалять награды.'
WHERE code = 'REWARD_VIEW';

UPDATE permissions SET
    short_description = 'Управление наградами.',
    long_description = 'Позволяет создавать, изменять и удалять награды. Не позволяет управлять достижениями, званиями или правилами геймификации.'
WHERE code = 'REWARD_MANAGE';

UPDATE permissions SET
    short_description = 'Просмотр списка званий.',
    long_description = 'Позволяет просматривать справочник званий (ученик недели, лучший преподаватель). Не позволяет изменять, добавлять или удалять звания.'
WHERE code = 'TITLE_VIEW';

UPDATE permissions SET
    short_description = 'Управление званиями.',
    long_description = 'Позволяет создавать, изменять и удалять звания. Не позволяет управлять достижениями, наградами или правилами геймификации.'
WHERE code = 'TITLE_MANAGE';

UPDATE permissions SET
    short_description = 'Просмотр правил геймификации.',
    long_description = 'Позволяет просматривать справочник правил геймификации: начисление баллов, условия получения достижений. Не позволяет изменять правила.'
WHERE code = 'GAMIFICATION_RULE_VIEW';

UPDATE permissions SET
    short_description = 'Управление правилами геймификации.',
    long_description = 'Позволяет создавать, изменять и удалять правила геймификации. Не позволяет управлять достижениями, наградами или званиями.'
WHERE code = 'GAMIFICATION_RULE_MANAGE';

-- ===================== REPORT =====================
UPDATE permissions SET
    short_description = 'Просмотр системных отчётов.',
    long_description = 'Позволяет открывать раздел отчётов и просматривать готовые отчёты: успеваемость, посещаемость, статистика. Не позволяет создавать новые отчёты.'
WHERE code = 'REPORT_VIEW';

UPDATE permissions SET
    short_description = 'Генерация системных отчётов.',
    long_description = 'Позволяет создавать новые отчёты и обновлять данные в существующих. Не позволяет удалять отчёты.'
WHERE code = 'REPORT_GENERATE';

-- Step 2b: Catch-all for any permissions added by intermediate migrations
-- that weren't covered by the specific UPDATE statements above.
UPDATE permissions
SET short_description = COALESCE(short_description, description),
    long_description  = COALESCE(long_description, description)
WHERE short_description IS NULL
   OR long_description IS NULL;

-- Step 3: Make columns NOT NULL after populating all data
ALTER TABLE permissions
    ALTER COLUMN short_description SET NOT NULL,
    ALTER COLUMN long_description SET NOT NULL;
