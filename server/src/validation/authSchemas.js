import { z } from 'zod';
import { GENDERS, VOLUNTEER_PURPOSES } from '../models/User.js';

const email = z.string().email().trim().toLowerCase();
const otp = z.string().regex(/^\d{6}$/, '6-digit code expected');
const password = z.string().min(8, 'Password must be at least 8 characters').max(128);
const personName = z.string().trim().min(1).max(60);
const phone = z.string().trim().min(4).max(32);

// Public self-registration. Only 'sponsor' or 'volunteer' — any other role
// is rejected here. Volunteers must also pick a state and a city in it
// (checked against the India list in the service). Purposes are no longer asked.
export const registerSchema = z
  .object({
    firstName: personName,
    lastName: personName,
    email,
    phone,
    password,
    dob: z.coerce.date().optional(),
    gender: z.enum(GENDERS).optional(),
    role: z.enum(['sponsor', 'volunteer']).default('sponsor'),
    serviceState: z.string().trim().min(1).max(120).optional(),
    serviceCity: z.string().trim().min(1).max(120).optional(),
    purposes: z.array(z.enum(VOLUNTEER_PURPOSES)).min(1).max(VOLUNTEER_PURPOSES.length).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.role !== 'volunteer') return;
    if (!v.serviceState) ctx.addIssue({ code: 'custom', path: ['serviceState'], message: 'Select your state' });
    if (!v.serviceCity) ctx.addIssue({ code: 'custom', path: ['serviceCity'], message: 'Select your city' });
  });

// Self-service profile edit. Only the safe fields a user owns — never role,
// email, or phone (those are login identifiers / verification anchors).
export const updateProfileSchema = z.object({
  firstName: personName.optional(),
  lastName: personName.optional(),
  dob: z.coerce.date().nullable().optional(),
  gender: z.enum(GENDERS).nullable().optional(),
  avatarUrl: z.string().url().max(500).nullable().optional(),
});

// Login accepts either an email or a phone number as the identifier.
export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email or phone is required'),
  password: z.string().min(1),
});

export const loginVerifyOtpSchema = z.object({
  email,
  otp,
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  email,
  otp,
  newPassword: password,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: password,
});
