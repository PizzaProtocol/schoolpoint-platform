# SCHOOLPOINT Frontend Architecture Discovery Report

## 1. Factual Architecture Structure

### Main Components
- **QuestionComposer**: Main component at `/frontend/src/features/question-editor/composer/QuestionComposer.tsx`
  - Orchestrates all sub-components
  - Manages state through `useQuestionComposerState` hook
  - Handles multiple question types through flexible content block system

### Key State Management
- **useQuestionComposerState Hook**: Provides context-bound state management with:
  - Guarded state updates (questionId + open + canEdit)
  - Immutable history snapshots with questionId tagging
  - Atomic history transactions (compute → record → commit)
  - Context validation for all operations

### Data Model (Question Types)
From `/frontend/src/features/content-studio/questions/types/Question.ts`:
- **Question Types**: SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, SHORT_TEXT, NUMBER, INPUT, MATCHING, ORDERING, EXPRESSION, FILL_IN_BLANKS, FILL_GAPS, INTERACTIVE_PDF, INTERACTIVE_IMAGE, SENTENCE_BUILDER
- **Content Block Types**: text, math, answer_placeholder, image
- **Answer Schemas**: Different schemas for different question types (number, expression, fill_in_blanks, choice)

## 2. Component Map

### Core Components
1. **QuestionComposer** - Main component that:
   - Manages state via `useQuestionComposerState`
   - Handles history via `useGapHistory`
   - Manages math blocks via `useMathBlockSwitching`
   - Coordinates various editors (text, math, fill-gaps, sentence builder)

2. **BlockEditor** - For editing content blocks with:
   - Math block handling
   - Block removal/movement
   - Focus management
   - Read-only mode support

3. **AnswerPanel** - For managing answers with:
   - Correct answer management
   - Placeholder management
   - Gap highlighting
   - Feedback mode support

4. **FillGapsInlineEditor** - Specialized editor for fill-in-the-blank questions

### Supporting Components
- **MathToolbarInline** - Math symbol insertion toolbar
- **MathAnswerAssist** - Math-based answer assistance
- **SentenceBuilderEditor/Preview** - For sentence construction tasks
- **ExplanationStepsEditor** - For step-by-step explanations

## 3. State and Data Model

### State Structure (ComposerState)
From `useQuestionComposerState.ts`:
```ts
interface ComposerState {
  questionType: QuestionType;
  contentBlocks: ContentBlock[];
  choiceOptions: ChoiceOption[];
  explanation: string;
  correctAnswer: string;
  correctAnswersByPlaceholder: Record<string, string[]>;
  placeholderSettings: Record<string, PlaceholderSettings>;
  sentenceTokens: SentenceToken[];
  sentencePresentationOrder: string[] | null;
  points: number;
  pointsText: string;
  difficultyLevel: number;
  answerFeedbackMode: AnswerFeedbackMode;
}
```

### Key State Dependencies
1. **questionType** - Determines visible components and validation rules
2. **contentBlocks** - Core data structure containing all question content
3. **correctAnswersByPlaceholder** - Maps placeholders to correct answers
4. **placeholderSettings** - Validation rules for text inputs
5. **sentenceTokens** - Tokenized representation of sentence-based questions

## 4. API Integration

### API Services
- **questionsApi** in `/frontend/src/features/content-studio/questions/api/questions.api.ts`:
  - `listByExercise`: Gets questions by exercise ID
  - `getById`: Gets single question by ID
  - `create`: Creates new questions
  - `updateVersion`: Updates question version
  - `createNewVersion`: Creates new question version
  - `publishVersion`: Publishes question version
  - `delete`: Deletes questions

### Data Flow
```mermaid
graph LR
  A[QuestionComposer] --> B[useQuestionComposerState]
  B --> C[State Updates]
  C --> D[Content Blocks]
  D --> E[Content Editor Components]
  E --> F[BlockEditor, AnswerPanel, etc.]
  F --> G[State Updates]
  G --> H[useGapHistory]
  H --> I[History Snapshots]
  I --> J[History Transactions]
  J --> K[State Commit]
```

## 5. Critical Mechanisms

### State Management
- **context-bound operations**: All state operations validated through `isContextValid`
- **immutable history**: Snapshots are deep-cloned to prevent unintended mutations
- **atomic transactions**: State changes and history recording happen together

### History Mechanism
- **useGapHistory Hook**:
  - Maintains history stack scoped to questionId
  - MAX_HISTORY = 50 snapshots limit
  - Records before/after state for undo/redo operations
  - Validates context before applying snapshots

### Type Switching
- **questionType** determines:
  - Visible components
  - Validation rules
  - Answer schema requirements
  - History management approach

### Answer Management
- **correctAnswersByPlaceholder** stores correct answers per placeholder
- **validationError** computed from `validateComposerState(state)`
- **isValid** derived from validation result

## 7. Critical Constraints

### State Isolation Requirements
- Each Task must have independent state to prevent interference
- History must be question-scoped, not editor-scoped
- Answer state must be isolated per Task

### Type Switching Challenges
- State must be preserved or properly reset when switching types
- Different question types have different block structures
- History must continue across type changes

### Answer State Management
- Each Task needs its own `correctAnswersByPlaceholder` map
- Validation must consider the active Task's question type
- Placeholder management must be task-scoped

## 7. Confirmed Facts

✅ **Component Structure**: QuestionComposer is the main component with modular sub-components  
✅ **State Management**: useQuestionComposerState provides context-bound state management  
✅ **History Mechanism**: useGapHistory handles undo/redo with question-scoped snapshots  
✅ **Data Model**: Clear type definitions for questions, blocks, and answers  
✅ **API Integration**: questionsApi provides CRUD operations for questions  
✅ **State Dependencies**: questionType, contentBlocks, correctAnswersByPlaceholder are key  

## 8. Critical Open Questions

1. **State Isolation**: How to ensure complete isolation between independent Tasks?
2. **Type Switching**: How to handle state transitions between different question types?
3. **History Management**: How to manage history for multiple independent Tasks?
4. **Answer State**: How to ensure answer state doesn't interfere between Tasks?

## 9. Recommendations

### Immediate Next Steps
1. **Create Task Structure Analysis** - Define how Tasks will be represented within the architecture
2. **Develop Implementation Plan** - Detailed steps for implementing task support
3. **Create Task Contract** - Formalize requirements and acceptance criteria
4. **Begin Implementation** - Start with foundational components (TaskContext, TaskContainer)

### Recommended Approach
Use a hybrid architecture where Tasks are sub-components within a single question, with independent state management through React Context. This balances isolation requirements with architectural simplicity and minimizes changes to existing components.

## 10. Conclusion

The frontend architecture for the question editor is sophisticated and well-structured, with a clear separation of concerns and robust state management. The key challenges for implementing complex tasks with multiple independent Tasks revolve around:

1. **State Isolation** - Ensuring Tasks don't interfere with each other's state
2. **Type Switching** - Managing state transitions between different question types
3. **Answer State** - Isolating answer state management per Task
4. **History Management** - Scoping history appropriately for multiple Tasks

The current architecture provides a solid foundation, but careful consideration will be needed to adapt it for the complex task requirements.

---

**Next Step Recommendation**: Begin implementation by creating the Task Context Provider and Task Container components, followed by enhancing the QuestionComposer state management for task-specific operations.