import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDbHealth } from './config/db.js';
import { errorMiddleware } from './utils/errors.js';
import authRouter from './routes/auth.js';
import accountsRouter from './routes/accounts.js';
import catalogRouter from './routes/catalog.js';
import ordersRouter from './routes/orders.js';
import inventoryRouter from './routes/inventory.js';
import stockImportsRouter from './routes/stockImports.js';
import customersRouter from './routes/customers.js';
import reportsRouter from './routes/reports.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

app.disable('x-powered-by');
app.use(
  cors({
    origin: CORS_ORIGIN.split(',').map((s) => s.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

app.get('/api/health', async (_req, res) => {
  try {
    const db = await checkDbHealth();
    res.json({ status: 'ok', database: db });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      error: {
        code: 'DB_UNAVAILABLE',
        message: err?.message || 'Chưa kết nối được SQL Server.',
      },
    });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/accounts', accountsRouter);
app.use('/api', catalogRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/inventory', inventoryRouter);
app.use('/api/stock-imports', stockImportsRouter);
app.use('/api/customers', customersRouter);
app.use('/api/reports', reportsRouter);

app.use((_req, res) => {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: 'API endpoint không tồn tại.' },
  });
});

app.use(errorMiddleware);

app.listen(PORT, () => {
  console.log(`QuanLyDoUong Backend API đang chạy tại http://localhost:${PORT}`);
  checkDbHealth()
    .then((db) => {
      console.log(
        `Đã kết nối SQL Server: ${db.serverName} / DB: ${db.databaseName} (${db.totalOrders} hóa đơn, ${db.totalDrinks} đồ uống)`
      );
    })
    .catch((err) => {
      console.warn(`[Cảnh báo kết nối DB] ${err.message}`);
    });
});
