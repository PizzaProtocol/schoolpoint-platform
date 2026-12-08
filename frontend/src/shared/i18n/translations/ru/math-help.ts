export const mathHelp = {
  // Main title and description
  title: 'Помощь по математическому редактору',
  description: 'Узнайте, как вводить математические выражения в SchoolPoint.',

  // Short hint under the editor
  shortHint: 'Подсказка: для степени используйте ^ (например, x^2). Полный список обозначений — в справке.',

  // Tooltip on the help icon
  openTooltip: 'Открыть справочник математического синтаксиса',

  // Placeholders used in search input
  searchPlaceholder: 'Поиск команд или примеров',
  searchAriaLabel: 'Поиск конкретных команд через поле выше',

  // Popover sections
  sections: {
    // Категория 1: Основные операции
    basicOperations: {
      title: 'Основные операции',
      examples: {
        addition: { 
          title: 'Сложение', 
          syntax: 'a + b', 
          preview: 'a + b', 
          description: 'Сложение' 
        },
        subtraction: { 
          title: 'Вычитание', 
          syntax: 'a - b', 
          preview: 'a - b', 
          description: 'Вычитание' 
        },
        multiplication: { 
          title: 'Умножение', 
          syntax: 'a * b', 
          preview: 'a ⋅ b', 
          description: 'Умножение' 
        },
        division: { 
          title: 'Деление', 
          syntax: 'a / b', 
          preview: 'a / b', 
          description: 'Деление' 
        },
        parentheses: { 
          title: 'Скобки и группировка', 
          syntax: '(a + b) * c', 
          preview: '(a + b)c', 
          description: 'Скобки и группировка' 
        },
        negative: { 
          title: 'Отрицательные числа', 
          syntax: '(-2)', 
          preview: '(-2)', 
          description: 'Отрицательные числа' 
        },
        negativeNumber: { 
          title: 'Отрицательное число', 
          syntax: '(-2)', 
          preview: '(-2)', 
          description: 'Отрицательное число' 
        },
      },
    },

    // Категория 2: Степени
    powers: {
      title: 'Степени',
      note: 'Символ ^ обозначает степень.',
      examples: {
        square: { 
          title: 'Квадрат', 
          syntax: 'x^2', 
          preview: 'x^2', 
          description: 'Квадрат' 
        },
        cube: { 
          title: 'Куб', 
          syntax: 'x^3', 
          preview: 'x^3', 
          description: 'Куб' 
        },
        genericPower: { 
          title: 'Любая степень', 
          syntax: 'a^n', 
          preview: 'a^n', 
          description: 'Любая степень' 
        },
        powerOfExpression: { 
          title: 'Степень выражения', 
          syntax: '(a + b)^2', 
          preview: '(a + b)^2', 
          description: 'Степень выражения' 
        },
        negativePower: { 
          title: 'Отрицательная степень', 
          syntax: 'a^(-2)', 
          preview: 'a^{-2}', 
          description: 'Отрицательная степень' 
        },
      },
    },

    // Категория 3: Дроби
    fractions: {
      title: 'Дроби',
      examples: {
        simple: { 
          title: 'Простая дробь', 
          syntax: 'a / b', 
          preview: '\\frac{a}{b}', 
          description: 'Простая дробь' 
        },
        fractionOfExpression: { 
          title: 'Дробь с выражением в числителе', 
          syntax: '(a + b) / c', 
          preview: '\\frac{a + b}{c}', 
          description: 'Дробь с выражением в числителе' 
        },
        fractionWithExpression: { 
          title: 'Дробь с выражением', 
          syntax: '(a + b) / c', 
          preview: '\\frac{a + b}{c}', 
          description: 'Дробь с выражением' 
        },
        complexFraction: { 
          title: 'Сложная дробь', 
          syntax: '(a + b) / (c + d)', 
          preview: '\\frac{a + b}{c + d}', 
          description: 'Сложная дробь' 
        },
      },
      note: 'Скобки явно определяют числитель и знаменатель.',
    },

    // Категория 4: Корни
    roots: {
      title: 'Корни',
      examples: {
        squareRoot: { 
          title: 'Квадратный корень', 
          syntax: 'sqrt(x)', 
          preview: '\\sqrt{x}', 
          description: 'Квадратный корень' 
        },
        rootOfExpression: { 
          title: 'Корень из выражения', 
          syntax: 'sqrt(a + b)', 
          preview: '\\sqrt{a + b}', 
          description: 'Корень из выражения' 
        },
      },
    },

    // Категория 5: Другие математические конструкции
    other: {
      title: 'Другие математические конструкции',
      supported: {
        powersOfExpressions: { title: 'Степени с выражениями (например, (x + y)^2)' },
        decimals: { title: 'Десятичные числа (например, 3.14)' },
        variables: { title: 'Переменные (одинарные буквы, например, x, y)' },
        coefficientVariablePairs: { title: 'Коэффициентно-переменные пары (например, 2x, -3y, 12ab)' },
        implicitMultiplication: { title: 'Неявное умножение (например, 2x, xy)' },
        comparisons: { title: 'Сравнительные операторы (<, >, ≤, ≥)' },
        equality: { title: 'Равенство (например, x = y)' },
      },
    },
  },

  // Popover notes and footer
  notes: {
    allExamplesMatchParser: 'Все примеры соответствуют возможностям текущего парсера.',
    searchForCommands: 'Поиск команд через поле выше.',
    insertExample: 'Нажмите "Вставить пример" для добавления готового элемента.',
    insertCommand: 'Нажмите "Вставить" для добавления команды в текущую позицию.',
    noMatches: 'Совпадающих примеров не найдено.',
  },
};