# Шаблон состояния задачи

> Рабочая форма Team Lead. Не является нормативным источником. Состав полей и допустимые значения — в разделе 11 протокола.

## Контроль версии протокола (операционное поле TL)

| Поле | Значение |
|---|---|
| `protocol_version` | Версия, прочитанная TL из поля `Версия:` файла `.ai/instructions/SCHOOLPOINT_AI_TEAM_PROTOCOL.md` |

Правило: TL фиксирует прочитанную версию в начале задачи и обновляет её после каждого перечитывания. При расхождении с полем `Версия:` в файле — остановка и эскалация PO.

## Обязательные поля состояния (раздел 11 протокола)

| Поле | Допустимые значения / формат | Кто ведёт / фиксирует / решает |
|---|---|---|
| `task_id` | ID задачи | TL |
| `task_name` | Название задачи | TL |
| `status` | Текущий статус задачи | TL |
| `current_stage` | 1–9 | TL |
| `tier` | 1 / 2 / 3 | TL на основании вывода Technical Analyst |
| `assigned_agent` | Роль или имя агента | TL |
| `product_brief_status` | Статус Product Brief | TL |
| `tech_spec_status` | Статус Tech Spec / техплана | TL |
| `gate_1_status` | `NOT_REQUIRED` / `PENDING` / `APPROVED` | TL фиксирует `PENDING` или `NOT_REQUIRED` согласно Tier и протоколу; PO решает `APPROVED` |
| `code_review_status` | `NOT_STARTED` / `PENDING` / `ACCEPTED` / `REJECTED` / `CLARIFICATION_REQUIRED` | TL фиксирует `NOT_STARTED` и `PENDING`; PO решает `ACCEPTED`, `REJECTED` или `CLARIFICATION_REQUIRED` |
| `qa_status` | `NOT_REQUIRED` / `PENDING` / `READY_FOR_ACCEPTANCE` / `REJECTED` | QA Engineer (итог проверки); TL фиксирует |
| `gate_2_status` | `PENDING` / `APPROVED` / `REJECTED` | TL фиксирует `PENDING`; PO решает `APPROVED` или `REJECTED` |
| `documentation_status` | Статус документации | TL |
| `open_blockers` | Открытые блокеры | TL |
| `rejection_iteration` | Номер итерации возврата | TL |
| `po_decisions` | Явные решения PO с формулировками | TL фиксирует; решение принимает PO |

## Ключевые правила

1. Поля `gate_1_status`, `code_review_status`, `gate_2_status` переходят в утверждающие состояния (`APPROVED` / `ACCEPTED`) **только на основании явного решения PO**.
2. При отсутствии решения PO — значение `PENDING` и остановка процесса.
3. TL не может самостоятельно утверждать указанные три статуса.
4. Нельзя переводить задачу на следующий этап, если обязательные поля предыдущего этапа не имеют допустимого завершённого состояния (раздел 11 протокола).
