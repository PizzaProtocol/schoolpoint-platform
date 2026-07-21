import { z } from 'zod';

export const emailChangeSchema = z.object({
  newEmail: z
    .string()
    .min(1, 'New email is required')
    .email('Please enter a valid email address')
    .transform((val) => val.trim().toLowerCase()),
  confirmNewEmail: z
    .string()
    .min(1, 'Please confirm your new email'),
  currentPassword: z
    .string()
    .min(1, 'Current password is required'),
}).refine(
  (data) => data.newEmail === data.confirmNewEmail,
  {
    message: 'Emails do not match',
    path: ['confirmNewEmail'],
  },
);

export type EmailChangeFormValues = z.infer<typeof emailChangeSchema>;