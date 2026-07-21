import React from 'react';
import { QuestionType } from '../../../core/enums';
import type { QuestionOption, CreateOptionRequest } from '../../../shared/model';

export interface RendererProps {
  options: QuestionOption[];
  onChange: (options: QuestionOption[]) => void;
  readonly?: boolean;
}

export interface QuestionRenderer {
  type: QuestionType;
  label: string;
  icon: React.ReactNode;
  component: React.ComponentType<RendererProps>;
  validate: (options: QuestionOption[]) => string | null;
  defaultOptions: () => CreateOptionRequest[];
  supportsMedia: boolean;
}

const registry = new Map<QuestionType, QuestionRenderer>();

export function registerRenderer(renderer: QuestionRenderer): void {
  registry.set(renderer.type, renderer);
}

export function getRenderer(type: QuestionType): QuestionRenderer {
  const r = registry.get(type);
  if (!r) throw new Error(`No renderer registered for type: ${type}`);
  return r;
}

export function getRegisteredTypes(): QuestionType[] {
  return Array.from(registry.keys());
}

export function getAllRenderers(): QuestionRenderer[] {
  return Array.from(registry.values());
}
