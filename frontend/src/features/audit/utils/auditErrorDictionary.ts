/**
 * Каталог локализации причин ошибок для Центра аудита.
 *
 * Приоритет определения:
 *   1. errorCode (бизнес-код ошибки)
 *   2. exceptionType (класс исключения)
 *   3. message (текст исключения)
 *   4. "Неизвестная ошибка"
 */

const ERROR_CODE_MAP: Record<string, string> = {
  DUPLICATE_ENTITY: 'Запись с такими данными уже существует.',
  ENTITY_IN_USE: 'Объект используется в других данных системы. Невозможно выполнить операцию.',
  ACCESS_DENIED: 'Недостаточно прав для выполнения операции.',
  AUTHENTICATION_REQUIRED: 'Необходимо выполнить вход в систему.',
  VALIDATION_ERROR: 'Не удалось пройти проверку введённых данных.',
  NOT_FOUND: 'Объект не найден.',
  CONFLICT: 'Конфликт данных. Обновите страницу и повторите попытку.',
  OPTIMISTIC_LOCK: 'Объект был изменён другим пользователем. Обновите страницу и повторите попытку.',
  DATA_INTEGRITY: 'Нарушена целостность данных.',
  BAD_CREDENTIALS: 'Неверные учётные данные.',
  TOKEN_EXPIRED: 'Истёк срок действия токена.',
  INVALID_TOKEN: 'Недействительный токен.',
  ACCOUNT_LOCKED: 'Учётная запись заблокирована.',
  ACCOUNT_DISABLED: 'Учётная запись отключена.',
  RATE_LIMIT: 'Слишком много запросов. Пожалуйста, повторите попытку позже.',
  BUSINESS_ERROR: 'Операция не может быть выполнена.',
  INTERNAL_ERROR: 'Внутренняя ошибка сервера.',
  METHOD_NOT_ALLOWED: 'Метод не поддерживается для данного endpoint.',
  INVALID_ARGUMENT: 'Неверное значение параметра.',
  UNKNOWN_ERROR: 'Неизвестная ошибка.',

  // ─── Legacy aliases (for compatibility with old audit records) ───
  FOREIGN_KEY_CONSTRAINT: 'Объект используется в других данных системы. Невозможно выполнить операцию.',
};

const EXCEPTION_TYPE_MAP: Record<string, string> = {
  DuplicateException: 'Запись с такими данными уже существует.',
  DuplicateKeyException: 'Запись с такими данными уже существует.',
  NotFoundException: 'Объект не найден.',
  NoResourceFoundException: 'Ресурс не найден.',
  EntityNotFoundException: 'Объект не найден.',
  ConflictException: 'Конфликт данных.',
  ForbiddenException: 'Доступ запрещён.',
  UnauthorizedException: 'Необходимо выполнить вход в систему.',
  AccessDeniedException: 'Недостаточно прав для выполнения операции.',
  InsufficientAuthenticationException: 'Необходимо выполнить вход в систему.',
  AuthenticationCredentialsNotFoundException: 'Необходимо выполнить вход в систему.',
  BadCredentialsException: 'Неверные учётные данные.',
  LockedException: 'Учётная запись заблокирована.',
  DisabledException: 'Учётная запись отключена.',
  AccountExpiredException: 'Срок действия учётной записи истёк.',
  ExpiredJwtException: 'Истёк срок действия токена.',
  JwtException: 'Недействительный токен.',
  SignatureException: 'Недействительная подпись токена.',
  MethodArgumentNotValidException: 'Не удалось пройти проверку введённых данных.',
  ConstraintViolationException: 'Нарушение ограничения. Проверьте введённые данные.',
  HandlerMethodValidationException: 'Не удалось пройти проверку введённых данных.',
  HttpMessageNotReadableException: 'Неверный формат запроса.',
  MissingServletRequestParameterException: 'Отсутствует обязательный параметр запроса.',
  MethodArgumentTypeMismatchException: 'Неверный тип параметра.',
  BusinessException: 'Операция не может быть выполнена.',
  DataIntegrityViolationException: 'Нарушена целостность данных.',
  HttpRequestMethodNotSupportedException: 'Метод не поддерживается для данного endpoint.',
  ObjectOptimisticLockingFailureException: 'Объект был изменён другим пользователем. Обновите страницу и повторите попытку.',
  OptimisticLockException: 'Объект был изменён другим пользователем. Обновите страницу и повторите попытку.',
  OptimisticLockingConflictException: 'Объект был изменён другим пользователем. Обновите страницу и повторите попытку.',
  BindException: 'Ошибка привязки данных. Проверьте введённые значения.',
  UsernameNotFoundException: 'Пользователь не найден.',
  RateLimitExceededException: 'Слишком много запросов. Пожалуйста, повторите попытку позже.',
  InvalidGrantException: 'Недействительный или просроченный токен.',
};

const MESSAGE_PATTERNS: { pattern: RegExp; message: string }[] = [
  { pattern: /duplicate\s+key|unique\s+constraint|already\s+exists/i, message: 'Запись с такими данными уже существует.' },
  { pattern: /foreign\s+key/i, message: 'Невозможно выполнить операцию. Объект используется в других данных системы.' },
  { pattern: /not\s+found/i, message: 'Объект не найден.' },
  { pattern: /access\s+denied|forbidden|insufficient\s+permissions/i, message: 'Недостаточно прав для выполнения операции.' },
  { pattern: /full\s+authentication\s+is\s+required/i, message: 'Необходимо выполнить вход в систему.' },
  { pattern: /authentication\s+required/i, message: 'Необходимо выполнить вход в систему.' },
  { pattern: /validation\s+failed|constraint\s+violation/i, message: 'Не удалось пройти проверку введённых данных.' },
  { pattern: /optimistic\s+lock/i, message: 'Объект был изменён другим пользователем. Обновите страницу и повторите попытку.' },
  { pattern: /data\s+integrity/i, message: 'Нарушена целостность данных.' },
  { pattern: /expired|token\s+expired/i, message: 'Истёк срок действия токена.' },
  { pattern: /too\s+many\s+requests|rate\s+limit/i, message: 'Слишком много запросов. Пожалуйста, повторите попытку позже.' },
  { pattern: /method\s+not\s+supported|not\s+allowed/i, message: 'Метод не поддерживается для данного endpoint.' },
  { pattern: /not\s+readable|malformed|unexpected\s+end\s+of\s+input/i, message: 'Неверный формат запроса.' },
  { pattern: /missing\s+required/i, message: 'Отсутствует обязательный параметр.' },
  { pattern: /resource\s+not\s+found|no\s+resource/i, message: 'Ресурс не найден.' },
];

export interface AuditErrorInfo {
  exceptionType?: string | null;
  errorCode?: string | null;
  message?: string | null;
}

export function translateAuditReason(info: AuditErrorInfo): string {
  const { exceptionType, errorCode, message } = info;

  if (errorCode) {
    const codeKey = errorCode.toUpperCase().replace(/\s+/g, '_');
    const mapped = ERROR_CODE_MAP[codeKey];
    if (mapped) return mapped;

    for (const [key, msg] of Object.entries(ERROR_CODE_MAP)) {
      if (codeKey.includes(key)) return msg;
    }
  }

  if (exceptionType) {
    const simpleName = exceptionType.includes('.')
      ? exceptionType.split('.').pop() ?? exceptionType
      : exceptionType;
    const mapped = EXCEPTION_TYPE_MAP[simpleName];
    if (mapped) return mapped;

    for (const [key, msg] of Object.entries(EXCEPTION_TYPE_MAP)) {
      if (simpleName.includes(key) || key.includes(simpleName)) return msg;
    }
  }

  if (message) {
    for (const { pattern, message: msg } of MESSAGE_PATTERNS) {
      if (pattern.test(message)) return msg;
    }
  }

  return 'Неизвестная ошибка.';
}
