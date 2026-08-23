import 'dotenv/config';
import 'express-async-errors'; // patches Express 4 to forward async route errors to the error handler
import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { Server } from 'socket.io';

import { authRouter } from './routes/auth.js';
import { sitesRouter } from './routes/sites.js';
import { vehiclesRouter } from './routes/vehicles.js';
import { tariffsRouter } from './routes/tariffs.js';
import { transactionsRouter } from './routes/transactions.js';
import { billingRouter } from './routes/billing.js';
import { registerSocketHandlers } from './sockets/index.js';

const app = express();
const httpServer = createServer(app);

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174')
  .split(',')
  .map((s) => s.trim());

const io = new Server(httpServer, { cors: { origin: allowedOrigins } });
app.set('io', io);
registerSocketHandlers(io);

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'parking-app-gov-backend' }));

app.use('/api/auth', authRouter);
app.use('/api/sites', sitesRouter);
app.use('/api/vehicles', vehiclesRouter);
app.use('/api/tariffs', tariffsRouter);
app.use('/api/transactions', transactionsRouter);
app.use('/api/billing', billingRouter);

// Central error handler — keeps route handlers free of try/catch boilerplate
// for straightforward Prisma/validation errors.
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

const port = process.env.PORT || 4000;
httpServer.listen(port, () => {
  console.log(`parking-app-gov backend listening on :${port}`);
});
