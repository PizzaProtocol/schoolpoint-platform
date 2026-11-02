export function translateResourceType(resourceType: string | undefined): string {
  switch (resourceType?.toUpperCase()) {
    case 'MEDIA_ASSET': return 'Медиа-актив (файл)';
    case 'PDF_DOCUMENT':
    case 'PDF_EXERCISE_DOCUMENT': return 'PDF-документ упражнения';
    case 'AUDIO_DOCUMENT':
    case 'EXERCISE_AUDIO_DOCUMENT': return 'Аудио-документ упражнения';
    case 'USER': return 'Пользователь';
    case 'LESSON': return 'Урок';
    default: return resourceType ? `Объект (${resourceType})` : 'Неизвестный объект';
  }
}

export function translateEventType(eventType: string | undefined): string {
  switch (eventType?.toUpperCase()) {
    case 'MEDIA_ASSET_CREATED': return 'Загрузка медиа-файла';
    case 'MEDIA_ASSET_ATTACHED': return 'Прикрепление файла к материалу';
    case 'MEDIA_ASSET_DETACHED': return 'Открепление файла от материала';
    case 'MEDIA_ASSET_SOFT_DELETED': return 'Перемещение файла в корзину';
    case 'MEDIA_ASSET_RESTORED': return 'Восстановление файла';
    case 'MEDIA_ASSET_HARD_DELETE_REQUESTED': return 'Запрос на полное удаление файла';
    case 'MEDIA_ASSET_HARD_DELETED': return 'Полное (физическое) удаление файла';
    case 'PDF_EXERCISE_DOCUMENT_SOFT_DELETED': return 'Мягкое удаление PDF-документа';
    case 'PDF_EXERCISE_DOCUMENT_RESTORED': return 'Восстановление PDF-документа';
    case 'USER_LOGIN': return 'Вход пользователя в систему';
    default: return eventType || 'Системное событие';
  }
}
