import type { ComponentType } from 'react';
import type { FieldMetadata } from '../core/types/field';

export interface EditorContext {
  field: FieldMetadata;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
  disabled?: boolean;
}

export interface EditorDefinition {
  name: string;
  component: ComponentType<EditorContext>;
  fieldTypes?: string[];
  priority?: number;
}

class EditorRegistryImpl {
  private editors = new Map<string, EditorDefinition>();

  register(definition: EditorDefinition): void {
    if (this.editors.has(definition.name)) {
      console.warn(`[EditorRegistry] Overwriting editor "${definition.name}"`);
    }
    this.editors.set(definition.name, definition);
  }

  get(name: string): EditorDefinition | undefined {
    return this.editors.get(name);
  }

  resolve(field: FieldMetadata): EditorDefinition {
    const customEditor = field.editor ? this.editors.get(field.editor) : undefined;
    if (customEditor) return customEditor;

    const typeMatch = Array.from(this.editors.values())
      .filter((r) => r.fieldTypes?.includes(field.type))
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    if (typeMatch.length > 0) return typeMatch[0];

    const textFallback = this.editors.get('text');
    if (textFallback) return textFallback;

    throw new Error(`[EditorRegistry] No editor found for field "${field.name}" (type: ${field.type})`);
  }

  has(name: string): boolean {
    return this.editors.has(name);
  }

  getAll(): EditorDefinition[] {
    return Array.from(this.editors.values());
  }

  remove(name: string): void {
    this.editors.delete(name);
  }
}

export const editorRegistry = new EditorRegistryImpl();
