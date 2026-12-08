# SCHOOLPOINT Task Contract

## Goal
Implement support for complex educational tasks where a single Question contains multiple independent Tasks, each with its own condition, type, answer format, correct answer, explanation, and step-by-step solution.

## Problem
The current question editor architecture supports single-task questions but lacks the structure to handle multiple independent Tasks within a single Question. This limitation prevents the creation of complex, multi-part educational tasks that require separate conditions, answer formats, and solutions.

## Current Behavior
The existing QuestionComposer component manages a single question with a single set of conditions, answer types, and validation rules. Tasks are not independently defined within the question structure, leading to:
- Inability to define multiple independent conditions
- Limited support for different answer formats within a single question
- Shared state that can interfere between different task components
- Single explanation and solution structure that doesn't accommodate multiple tasks

## Expected Behavior
The system should support multiple independent Tasks within a single Question, where:
- Each Task has its own condition/statement
- Each Task has its own type (e.g., fill-in-the-blank, multiple choice, short text)
- Each Task has its own answer format and correct answer
- Each Task has its own explanation and step-by-step solution
- Tasks can be independently selected, edited, and validated
- State management prevents interference between Tasks
- History and validation operate on a per-Task basis

## Scope
### In Scope
- Task-specific state management within a single Question
- Independent task conditions and explanations
- Task-specific answer formats and validation
- Task-scoped history and undo/redo operations
- Task-specific type switching and state preservation
- Task-specific validation and error handling

### Out of Scope
- Database schema changes
- API endpoint modifications
- Authentication/authorization changes
- Major architectural changes to question structure
- Cross-question Task dependencies (unless explicitly required)

## Acceptance Criteria
1. Multiple independent Tasks can be created within a single Question
2. Each Task maintains its own state independently
3. Type switching between Tasks preserves task-specific state
4. History operations work correctly within Task boundaries
5. Validation works correctly for each Task independently
6. UI components render Task-specific content appropriately
7. API integration remains unchanged and functional
8. No regression in existing single-task question functionality

## Constraints
- Must maintain backward compatibility with existing single-task questions
- Cannot modify API contracts or database schema
- Should minimize changes to existing QuestionComposer component
- Must preserve existing state management patterns where possible
- Task isolation must be achieved without major architectural changes

## Affected Areas
- **Backend**: No changes required (API endpoints remain unchanged)
- **Frontend**: 
  - QuestionComposer component (enhancements for task support)
  - Question types and content blocks (existing structure supports multiple Tasks)
  - State management hooks (enhancements for task-specific operations)
  - UI components (existing components can be reused with task-specific parameters)
- **Database**: No changes required (existing schema supports complex content structures)
- **Security**: No changes required (existing permission model applies)

## Open Questions
1. Should Tasks be represented as separate questions within a single exercise, or as sub-components within a single question?
2. How should task-specific state be isolated while maintaining overall question state?
3. What is the optimal approach for task-specific history management?
4. How should type switching between tasks be handled to preserve state?
5. What validation rules should apply to individual Tasks vs. the overall question?

## Assumptions
- The existing content block structure can represent multiple independent Tasks within a single question
- Existing state management patterns can be extended to support task-specific state isolation
- Existing history management can be adapted for task-specific scoping
- Current API endpoints support complex question structures without modification
- The system can handle multiple Tasks without performance degradation

## Implementation Notes
- The existing content block system (ContentBlock type) can be extended to represent individual Tasks
- Task-specific state can be managed through context-bound operations within the existing QuestionComposerState
- History management can be adapted to work at the Task level or maintain question-level history with task-specific markers
- UI components can be enhanced to support Task-specific rendering without major redesign