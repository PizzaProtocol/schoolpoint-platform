export const roleAudit = {
  // Event titles
  permissionsUpdated: 'Разрешения обновлены',
  addedPermission_one: 'Добавлено {{n}} разрешение',
  addedPermission_few: 'Добавлено {{n}} разрешения',
  addedPermission_many: 'Добавлено {{n}} разрешений',
  removedPermission_one: 'Удалено {{n}} разрешение',
  removedPermission_few: 'Удалено {{n}} разрешения',
  removedPermission_many: 'Удалено {{n}} разрешений',
  permissionsChanged: 'Изменён состав разрешений',
  roleAssigned: 'Роль назначена',
  roleRemoved: 'Роль снята',
  roleCreated: 'Роль создана',
  roleUpdated: 'Роль обновлена',
  roleDeleted: 'Роль удалена',
  roleRestored: 'Роль восстановлена',

  // Detail labels
  changes: 'Изменения',
  totalPermissions: 'разрешений',
  afterChange: 'После изменения',
  addedPermissions: 'Добавленные разрешения',
  removedPermissions: 'Удалённые разрешения',
  previousRole: 'Предыдущая роль',
  newRole: 'Новая роль',
  total: 'Всего',
  actor: 'Инициатор',
  username: 'Имя пользователя',
  displayName: 'Отображаемое имя',
  role: 'Роль',
  target: 'Цель',
  correlationId: 'ID корреляции',
  ipAddress: 'IP-адрес',
  eventId: 'ID события',
  roleDetails: 'Детали роли',
  roles: 'роли',
  targetCode: 'Код цели',
  targetId: 'ID цели',
  noRoleData: 'Нет данных',

  // Summary messages
  forRole: '{{event}} для {{role}}',
  assignedTo: '{role} назначена пользователю {user}',
  removedFrom: '{role} снята с пользователя {user}',
  permissionsFor: 'Разрешения для {role}',

  // Filters
  searchPlaceholder: 'Поиск событий аудита...',
  filterEventType: 'Тип события',
  filterResult: 'Результат',
  filterDateFrom: 'Дата с',
  filterDateTo: 'Дата по',
  all: 'Все',
  success: 'Успешно',
  failure: 'Ошибка',
  apply: 'Применить',
  reset: 'Сбросить',
  filters: 'Фильтры',

  // Empty / Loading
  emptyTitle: 'События аудита не найдены.',
  emptySubtitle: 'Эта роль ещё не была изменена.',
  loadFailed: 'Не удалось загрузить события аудита.',
  retry: 'Повторить',

  none: 'Нет',
  // Empty / No diff
  noDiffInfo: 'Информация об изменениях отсутствует.',

  // Relative time
  justNow: 'только что',
  minutesAgo: '{n} мин. назад',
  hoursAgo: '{n} ч. назад',
  daysAgo: '{n} д. назад',
  yesterday: 'вчера',
  lessDetails: 'Подробнее',
  lessDetailsClose: 'Скрыть',
  technicalInfo: 'Техническая информация',
  totalAfter: 'Итог',
  showMore: 'Показать ещё',

  // Pagination
  pageOf: '{current} из {total} · {totalElements} событий',
};
