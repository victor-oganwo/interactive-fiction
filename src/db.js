import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '@prisma/client';

// The CLI (prisma.config.mjs) and the server MUST point to the same SQLite file.
const url = process.env.DATABASE_URL ?? 'file:./prisma/dev.db';
const adapter = new PrismaBetterSqlite3({ url });
export const prisma = new PrismaClient({ adapter });
