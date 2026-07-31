const staticMap = {
  // Auth
  'Неверный email или пароль': 'auth.wrongCredentials',
  'Заполните все поля': 'auth.fillAllFields',
  'Некорректный формат email': 'auth.invalidEmail',
  'Пользователь с таким email уже существует': 'auth.emailExists',
  'Пароль должен содержать не менее 6 символов': 'auth.passwordTooShort',
  'Новый пароль должен содержать не менее 6 символов': 'auth.passwordTooShort',
  'Неверный текущий пароль': 'auth.wrongCurrentPassword',
  'Введите текущий пароль': 'auth.enterCurrentPw',
  'Код истёк. Запросите новый код': 'auth.codeExpired',
  'Код истёк. Запросите новый': 'auth.codeExpired',
  'Превышено количество попыток. Запросите новый код': 'auth.tooManyAttempts',
  'Некорректный запрос': 'auth.invalidRequest',
  'Email не подтверждён. Проверьте почту': 'auth.emailNotVerified',
  'Укажите email': 'auth.enterEmail',
  'Укажите email и код': 'auth.fillAllFields',
  'Если аккаунт существует, код отправлен': 'auth.codeSentGeneric',
  'Если аккаунт существует, код отправлен на email': 'auth.codeSentGeneric',
  'Аккаунт с таким email не найден': 'auth.accountNotFound',
  'Код подтверждения отправлен на email': 'auth.codeSentToEmail',
  'Код подтверждения отправлен': 'auth.codeSentToEmail',
  'Код сброса пароля отправлен на email': 'auth.resetCodeSent',
  'Email подтверждён. Теперь вы можете войти': 'auth.emailVerified',
  'Пароль успешно изменён': 'auth.passwordChanged',
  'Пароль изменён': 'auth.passwordChanged',
  'Этот email уже используется другим пользователем': 'auth.emailExists',

  // Upload
  'Файл слишком большой. Максимум 10 МБ': 'error.fileTooLarge',
  'Файл не загружен': 'error.fileNotUploaded',
  'Разрешены только изображения (jpeg, jpg, png, gif, webp) и PDF': 'error.fileTypeNotAllowed',

  // Subscriptions
  'Недопустимый тариф': 'error.invalidPlan',
  'Недопустимый статус': 'error.invalidStatus',
  'Подписка не найдена': 'error.subscriptionNotFound',

  // Articles
  'Статья не найдена': 'error.articleNotFound',
  'Название статьи обязательно': 'error.articleTitleRequired',
  'Статус должен быть approved или rejected': 'error.invalidArticleStatus',
  'Статья удалена': 'error.articleDeleted',

  // Users
  'Недопустимая роль': 'error.invalidRole',
  'Только суперадмин может назначать суперадминов': 'error.superadminOnly',
  'Пользователь не найден': 'error.userNotFound',
  'Нельзя удалить собственный аккаунт': 'error.cantDeleteSelf',
  'Пользователь удалён': 'error.userDeleted',

  // Categories
  'Название категории обязательно': 'error.categoryNameRequired',
  'Категория не найдена': 'error.categoryNotFound',
  'Категория удалена': 'error.categoryDeleted',

  // Journals
  'Журнал не найден': 'error.journalNotFound',
  'Название журнала обязательно': 'error.journalNameRequired',
  'Журнал удалён': 'error.journalDeleted',

  // Blog
  'Пост не найден': 'error.postNotFound',
  'Пост удалён': 'error.postDeleted',

  // Organizations
  'Организация не найдена': 'error.orgNotFound',
  'Организация удалена': 'error.orgDeleted',

  // Authors
  'Автор не найден': 'error.authorNotFound',
  'Автор удалён': 'error.authorDeleted',

  // Pages
  'Страница не найдена': 'error.pageNotFound',

  // Settings
  'Настройки обновлены': 'error.settingsUpdated',

  // External
  'Нужен DOI': 'error.doiRequired',
  'Нужен поисковый запрос': 'error.searchQueryRequired',
  'Нужно имя автора': 'error.authorNameRequired',

  // Global
  'Внутренняя ошибка сервера': 'error.serverError',
  'Слишком много попыток. Повторите через 15 минут.': 'error.tooManyRequests15',
  'Слишком много запросов. Повторите через минуту.': 'error.tooManyRequests1',
}

export function translateBackendError(message, t) {
  if (!message) return ''

  // Static match
  if (staticMap[message]) return t(staticMap[message])

  // Dynamic: "Неверный код. Осталось попыток: N"
  const codeMatch = message.match(/Неверный код\.?\s*Осталось попыток:\s*(\d+)/)
  if (codeMatch) {
    return `${t('auth.wrongCode')}. ${t('auth.attemptsLeft')}: ${codeMatch[1]}`
  }

  // Dynamic: "Удалено N записей"
  const deletedMatch = message.match(/Удалено (\d+) записей/)
  if (deletedMatch) {
    return `${t('error.deletedEntries')}: ${deletedMatch[1]}`
  }

  // Dynamic: DOI error with details
  const doiMatch = message.match(/Статья не найдена по DOI/)
  if (doiMatch) return t('error.doiNotFound')

  // Fallback — return original message
  return message
}
