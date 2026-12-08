# Этап 8.0 — подтверждение входных артефактов

Дата: 2025-02-14  
Статус: все обязательные входные артефакты присутствуют и непусты.

| Артефакт | Роль | Наличие | Строк | SHA-256 |
|---|---|---|---|---|
| `docs/spec/task-2-fraction-reduction-spec.md` | Спецификация Этапа 2 | ✅ | 244 | `5ac51a0e9c8b542d6271e4c0ce60322fb54ab4e313f1bfd0ff4a6cfa7caa45c4` |
| `docs/spec/task-3-1-step-contract.md` | Контракт шага Этапа 3.1 | ✅ | 84 | `cb25a5759c7269bff23aa6122b972052e85e68975d1bcff4e4527251cf32dd07` |
| `docs/spec/task-3-1-explanation-language.md` | Язык explanation | ✅ | 107 | `280ce8feeaecc7eaecc199bccf62b08bb593a189d4ce36e26fdb1a6a12780038` |
| `docs/spec/task-3-report.md` | Отчёт Этапа 3 | ✅ | 169 | `fa6c9373ec744ab6badeb347216bed3b19d11116dcfe023895858922945533a0` |
| `docs/spec/task-4-report.md` | Отчёт Этапа 4 | ✅ | 174 | `aedc4b01c09ce065ea958af196cdd3f6577dd9904e948d33d909cc19db1baba9` |
| `docs/spec/task-4-open-questions.md` | Решения по открытым вопросам Этапа 4 | ✅ | 57 | `c9716daa0944375695773da1a369638a1c01d513dbdf10dfc3f1088ca395c69c` |
| `docs/spec/task-5-2-no-merge-criterion.md` | Критерий 5.2 | ✅ | 122 | `dab222a6b1f7731256b6bf9d403f2094287ef2120c04a393ce66905208f83805` |
| `docs/spec/task-5-report.md` | Отчёт Этапа 5 | ✅ | 239 | `20d744af03ef4ed519f38e01704288a3de34ea0da091d97a0ea33acf2fb90d6d` |
| `docs/spec/task-6-report.md` | Отчёт Этапа 6 | ✅ | 198 | `a8a2009454a4f43faf1ef875e52219d229dda9d7f8867b7acc0d4a65387715a9` |
| `docs/spec/task-7-report.md` | Отчёт Этапа 7 | ✅ | 151 | `a4c72763f21bdffd7d691761f9fc2c316d8097ff7422acf6ae750ed2bc61307f` |
| `docs/audit/task-1-8-addendum.md` | Addendum 1.8 | ✅ | 143 | `7091957c65bcf2ad99a96091a6769e7268d4cff658cf3c73f0dcf38df52e4efa` |
| `frontend/src/features/lesson-editor/model/math-engine/steps.ts` | Генератор шагов | ✅ | 603 | `e7fbc873b7f09103f34d23321aac072ba69376cd048e84730060b9800b8d64f1` |
| `frontend/src/features/lesson-editor/model/math-engine/types.ts` | Публичный контракт Math Engine | ✅ | 147 | `842f4ad4454d467bf6b13a91916295a292d92b3e2dd40640876b9e9e6ea669fd` |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/verification/TransitionMatcher.java` | Backend TransitionMatcher | ✅ | 1010 | `22f76d5d263862e5c2c696b852af35f761584c53a4756c18c2cc24d149eaee9c` |
| `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/verification/TransitionMatcherTest.java` | Backend matcher tests | ✅ | 530 | `a0586e4810e8422f96c65262d55bd732fbd10bbe6fb625ebec0e314e1612d810` |
| `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/verification/TransitionValidatorTest.java` | Backend validator tests | ✅ | 568 | `4b0ab7bb41757a1762508a838863c2b8e5e950f24f27c2572b45b866eeaa624d` |

## Проверка согласованности

- `docs/spec/task-4-open-questions.md` содержит ровно 3 принятых решения и раздел «Что осталось открытым: ничего».
- Все три решения Этапа 4 не пересматривались.
- `docs/spec/task-3-1-step-contract.md` согласован с публичными типами `CalculationStep`: поля `ruleId`, `stepType`, `isIntermediate`, `gcd`, `divisor`, `numeratorOperation`, `denominatorOperation` присутствуют.
- Source-файлы и test-файлы, необходимые для регрессии Этапа 8, присутствуют.
