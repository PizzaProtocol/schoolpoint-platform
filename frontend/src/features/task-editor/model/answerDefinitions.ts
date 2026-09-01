import type { TaskInputDefinition } from './types';
import type { InputType } from '../../lesson-editor/model/types';

export function createAnswerDefinition(
  id: string,
  inputType: InputType = 'TEXT',
): TaskInputDefinition {
  return {
    id,
    inputType,
    correctAnswers: [],
    caseSensitive: false,
    charWidth: 14,
  };
}
