import { z } from 'zod';

const trimmedMin = (min: number, max: number, requiredMsg: string, maxMsg: string) =>
  z.string()
    .trim()
    .min(min, { message: requiredMsg })
    .max(max, { message: maxMsg });

const nullableDescription = z.preprocess(
  (v) => {
    if (typeof v === 'string') {
      const trimmed = v.trim();
      return trimmed === '' ? null : trimmed;
    }
    return v ?? null;
  },
  z.string()
    .max(1000, { message: 'gradeLevels.validation.descriptionMax' })
    .nullable()
    .optional(),
);

export const gradeLevelCreateSchema = z.object({
  name: trimmedMin(1, 100, 'gradeLevels.validation.nameRequired', 'gradeLevels.validation.nameMax'),
  description: nullableDescription,
  educationSystemId: z.number({ required_error: 'gradeLevels.validation.educationSystemRequired' })
    .positive({ message: 'gradeLevels.validation.educationSystemRequired' }),
  sortOrder: z.number()
    .min(0, { message: 'gradeLevels.validation.sortOrderMin' })
    .optional(),
});

export const gradeLevelUpdateSchema = z.object({
  name: trimmedMin(1, 200, 'gradeLevels.validation.nameRequired', 'gradeLevels.validation.nameMax'),
  description: nullableDescription,
  sortOrder: z.number({ required_error: 'gradeLevels.validation.sortOrderRequired' })
    .min(0, { message: 'gradeLevels.validation.sortOrderMin' }),
  isActive: z.boolean({ required_error: 'gradeLevels.validation.isActiveRequired' }),
});

export const gradeLevelFormSchema = z.object({
  name: gradeLevelCreateSchema.shape.name,
  description: gradeLevelCreateSchema.shape.description,
  educationSystemId: gradeLevelCreateSchema.shape.educationSystemId,
  sortOrder: z.number().min(0).optional(),
  isActive: z.boolean(),
});

export type GradeLevelFormValues = z.infer<typeof gradeLevelFormSchema>;
export type GradeLevelCreateFormValues = z.infer<typeof gradeLevelCreateSchema>;
export type GradeLevelUpdateFormValues = z.infer<typeof gradeLevelUpdateSchema>;
