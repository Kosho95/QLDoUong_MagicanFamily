import sql from 'mssql';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function buildDbConfig() {
  const server = process.env.DB_SERVER?.trim();
  const database = process.env.DB_NAME?.trim() || 'QuanLyDoUongDB';
  const user = process.env.DB_USER?.trim();
  const password = process.env.DB_PASSWORD;
  const instanceName = process.env.DB_INSTANCE?.trim() || '';
  const portRaw = process.env.DB_PORT?.trim() || '';
  const trustServerCertificate = (process.env.DB_TRUST_CERT ?? 'true').toLowerCase() === 'true';
  const encrypt = (process.env.DB_ENCRYPT ?? 'false').toLowerCase() === 'true';

  if (!server || !user || password === undefined || password === '') {
    throw new Error(
      'Thiếu cấu hình DB trong backend/.env (cần DB_SERVER, DB_NAME, DB_USER, DB_PASSWORD). Hãy sao chép backend/.env.example thành backend/.env và điền thông tin kết nối.'
    );
  }

  const config = {
    server,
    database,
    user,
    password,
    options: {
      encrypt,
      trustServerCertificate,
      enableArithAbort: true,
      useUTC: false,
    },
    pool: {
      max: 15,
      min: 1,
      idleTimeoutMillis: 30000,
    },
    requestTimeout: 30000,
    connectionTimeout: 15000,
  };

  if (instanceName) {
    config.options.instanceName = instanceName;
  } else if (portRaw) {
    const port = Number(portRaw);
    if (!Number.isInteger(port) || port <= 0 || port > 65535) {
      throw new Error(`DB_PORT không hợp lệ: "${portRaw}"`);
    }
    config.port = port;
  }

  return config;
}

let poolPromise = null;

export async function getPool() {
  if (!poolPromise) {
    const config = buildDbConfig();
    poolPromise = sql.connect(config).catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

export async function checkDbHealth() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT
      DB_NAME() AS databaseName,
      @@SERVERNAME AS serverName,
      (SELECT COUNT(*) FROM dbo.HoaDon) AS totalOrders,
      (SELECT COUNT(*) FROM dbo.DoUong) AS totalDrinks
  `);
  return result.recordset[0];
}

export { sql };
