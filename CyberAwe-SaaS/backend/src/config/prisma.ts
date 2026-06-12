import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import pg from "pg";
import { env } from "./env.js";

const pool = new pg.Pool({ connectionString: env.databaseUrl });
export const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
