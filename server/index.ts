import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createExpressMiddleware } from '@trpc/server/adapters/express';
import { appRouter } from './routers.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN?.split(',') ?? true }));
app.use('/trpc', createExpressMiddleware({
  router: appRouter,
  createContext: ({ req }) => {
    const headerUser = Number(req.headers['x-user-id']);
    return { userId: Number.isFinite(headerUser) && headerUser > 0 ? headerUser : 1 };
  },
}));
app.get('/health', (_, res) => res.json({ ok: true, service: 'formula-1-milhao' }));
const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => console.log(`API on :${port}`));
