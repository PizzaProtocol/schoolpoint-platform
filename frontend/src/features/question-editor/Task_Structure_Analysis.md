# SCHOOLPOINT Task Structure Analysis

## Overview

This document outlines the architectural considerations for implementing complex tasks with multiple independent Tasks within the existing question editor architecture.

## Current Architecture Limitations

### 1. Single State Object
The current `ComposerState` is a single object containing all question data. This creates challenges for:
- Isolating state between independent Tasks
- Managing state transitions between Tasks
- Maintaining history integrity across Task boundaries

### 2. Single Question Context
The `useQuestionComposerState` hook is designed around a single question context. For multiple Tasks, we need to:
- Determine if Tasks should be separate questions or sub-components
- Determine how to manage state between Tasks
- Determine how to handle history across Task boundaries

### 3. Single History Scope
The `useGapHistory` hook maintains history for a single question. For multiple Tasks, we need to:
- Determine if history should be per-Task or per-question
- Determine how to prevent history interference between Tasks

## Proposed Solutions

### Solution 1: Task as Separate Question
**Approach**: Treat each Task as a separate question with its own question ID.

**Advantages**:
- Natural isolation of state
- Independent history management
- Clear API boundaries
- Leverages existing architecture

**Challenges**:
- Increased question count in database
- More complex exercise management
- Potential performance implications

### Solution 2: Task as Sub-Component
**Approach**: Treat Tasks as sub-components within a single question.

**Advantages**:
- Reduced question count
- Simpler exercise structure
- Easier exercise management

**Challenges**:
- Complex state isolation requirements
- History management complexity
- Potential for state interference

### Solution 2a: Task-Specific State Hooks
**Approach**: Create separate state hooks for each Task component.

**Implementation**:
- `useTask1State`, `useTask2State`, etc.
- Each hook manages its own state slice
- Main `QuestionComposerState` coordinates between hooks

**Advantages**:
- Clean separation of concerns
- Clear ownership of state
- Easier testing and maintenance

**Challenges**:
- Complex coordination between hooks
- Potential for state duplication
- Need for careful interface design

## 3. Recommended Approach

### Recommended Architecture: Hybrid Approach

**Core Concept**: Use a parent question with multiple independent Task components, each with its own state management.

### Implementation Plan

### 1. Task Container Component
Create a `TaskContainer` component that:
- Manages task-specific state
- Provides context for Task components
- Handles task-specific history if needed

### 2. Task-Specific State Management
Each Task component should have:
- Independent state management
- Task-scoped history (if needed)
- Clear interface boundaries

### 3. State Isolation Strategy
- Use React Context to isolate Task state
- Ensure state updates are context-bound
- Prevent state leakage between Tasks

### 4. History Management Strategy
- Determine if history should be:
  - Per-Task (if Tasks are independent)
  - Per-Question (if Tasks share history)
- Implement appropriate history scoping

### 5. Type Switching Considerations
- Ensure type switching doesn't interfere with Task state
- Maintain task context during type changes
- Preserve task-specific state during transitions

## 4. Key Implementation Areas

### 1. Task Container
- Manages task-specific state
- Provides context for Task components
- Handles task-specific history if needed

### 2. Task Component Pattern
Each Task should follow this pattern:
- Independent state management
- Task-scoped components
- Clear interface boundaries
- Minimal dependencies on parent state

## 5. Risk Assessment

### High Risk Items
- State interference between Tasks
- History management complexity
- Type switching interference
- Component reuse conflicts

### Medium Risk Items
- Component lifecycle management
- State initialization patterns
- API integration complexity

### Low Risk Items
- UI component reuse
- Styling consistency
- Basic state management

## 6. Next Steps

1. **Define Task Structure** - Determine if Tasks are separate questions or sub-components
2. **Design State Isolation Pattern** - Choose between Task-specific hooks or container pattern
3. **Define History Strategy** - Determine history scoping for Tasks
4. **Develop Implementation Plan** - Create detailed steps for implementation
4. **Validate with Code Review** - Review implementation approach with team

---

This analysis concludes the architectural discovery phase. The next step is to develop a detailed implementation plan based on the chosen architectural approach.