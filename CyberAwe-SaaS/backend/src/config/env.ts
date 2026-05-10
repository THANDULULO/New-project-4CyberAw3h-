import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  API_PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().url().default("http://localhost:5173"),
  DATABASE_URL: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(16).default("development-secret-change-before-production")
});

const parsed = envSchema.parse(process.env);

export const env = {
  apiPort: parsed.API_PORT,
  frontendUrl: parsed.FRONTEND_URL,
  databaseUrl: parsed.DATABASE_URL,
  jwtSecret: parsed.JWT_SECRET
};

