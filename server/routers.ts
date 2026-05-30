import { initTRPC, TRPCError } from '@trpc/server';
import { z } from 'zod';
import * as db from './db.js';
import * as engine from './autonomousSearchEngine.js';

export type Context = { userId: number };
const t = initTRPC.context<Context>().create();

const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.userId) throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Usuário não autenticado.' });
  return next({ ctx });
});

async function owned(ctx: Context, id?: number) {
  const search = id ? await db.getSearch(id) : await db.getLatestSearch(ctx.userId);
  if (!search || search.userId !== ctx.userId) throw new TRPCError({ code: 'NOT_FOUND', message: 'Busca não encontrada.' });
  return search;
}

const levelSchema = z.enum(['INFO','SUCCESS','WARNING','ERROR','DEBUG']);

export const appRouter = t.router({
  startSearch: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(1_000_000_000).optional() }).optional())
    .mutation(({ ctx, input }) => engine.startSearch(ctx.userId, input?.limit ?? 1_000_000)),
  stopSearch: protectedProcedure.mutation(async ({ ctx }) => {
    const search = await owned(ctx);
    await engine.stopSearch(search.id);
    return true;
  }),
  resumeSearch: protectedProcedure.mutation(async ({ ctx }) => {
    const search = await owned(ctx);
    await engine.resumeSearch(search.id);
    return true;
  }),
  getSearchState: protectedProcedure.query(async ({ ctx }) => owned(ctx)),
  getBestFormulas: protectedProcedure.query(async ({ ctx }) => db.getBestResults((await owned(ctx)).id, 5)),
  getLogs: protectedProcedure
    .input(z.object({ level: levelSchema.optional(), limit: z.number().int().min(1).max(500).optional() }).optional())
    .query(async ({ ctx, input }) => db.getLogs((await owned(ctx)).id, input?.level, input?.limit ?? 100)),
  setFailureThreshold: protectedProcedure
    .input(z.object({ threshold: z.number().int().min(1).max(10) }))
    .mutation(async ({ ctx, input }) => {
      const search = await owned(ctx);
      await db.updateSearchState(search.id, { failureThreshold: input.threshold });
      await db.addLog(search.id, 'INFO', `Tentativas sem melhoria configuradas para ${input.threshold}.`);
      return true;
    }),
  getSearchHistory: protectedProcedure.query(({ ctx }) => db.getLatestSearch(ctx.userId)),
});

export type AppRouter = typeof appRouter;
