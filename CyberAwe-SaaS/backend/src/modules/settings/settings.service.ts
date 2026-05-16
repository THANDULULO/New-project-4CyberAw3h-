import { z } from "zod";
import { prisma } from "../../config/prisma.js";

export const userPreferenceSchema = z.object({
  theme: z.enum(["system", "light", "dark"]).optional(),
  notificationsEmail: z.boolean().optional(),
  notificationsInApp: z.boolean().optional(),
  soundEnabled: z.boolean().optional(),
  musicEnabled: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
  language: z.string().min(2).max(12).optional()
});

export type UserPreferenceInput = z.infer<typeof userPreferenceSchema>;

export async function getUserPreferences(userId: string) {
  return prisma.userPreference.upsert({
    where: { userId },
    create: {
      userId
    },
    update: {}
  });
}

export async function updateUserPreferences(userId: string, input: UserPreferenceInput) {
  return prisma.userPreference.upsert({
    where: { userId },
    create: {
      userId,
      ...input
    },
    update: input
  });
}
