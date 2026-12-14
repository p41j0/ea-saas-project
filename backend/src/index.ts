// dotenv dimuat PALING AWAL. middleware/auth.ts melempar Error saat JWT_SECRET
// belum ada pada saat modul di-import, sedangkan import modul rute berjalan
// sebelum baris kode manapun di file ini dieksekusi.
import 'dotenv/config';

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { pool } from './db';
import { errorHandler } from './middleware/error';
import { authenticateJWT } from './middleware/auth';
import licenseRoutes from './routes/license.routes';
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import adminRoutes from './routes/admin.routes';
import paymentRoutes from './routes/payment.routes';
import brokerRoutes from './routes/broker.routes';
import backtestRoutes from './routes/backtest.routes';
import eaRoutes from './routes/ea.routes';

const app = express();
const PORT = process.env.PORT || 4000;

// FRONTEND_URL digunakan untuk CORS allowlist
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

// Trust proxy diatur ke 1 karena app berada di belakang nginx reverse proxy.
// Ini penting untuk express-rate-limit menghitung limit per-IP pengguna
// sebenar, bukan per-IP nginx proxy (yang sama untuk semua request).
app.set('trust proxy', 1);

// Global rate limiter
const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak permintaan, coba lagi nanti' },
});

app.disable('x-powered-by');
app.use(helmet({
  // Kebijakan Keamanan Konten yang restriktif untuk API JSON. Tidak ada
  // sumber luar yang wajib dimuat; only allow ourselves.
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      fontSrc: ["'self'"],
      imgSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  crossOriginEmbedderPolicy: false,
}));
// CORS hanya mengizinkan origin yang terdaftar di FRONTEND_URL (bisa daftar
// dipisah koma). Origin lain ditolak tanpa credentials.
const allowedOrigins = frontendUrl
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    // izinkan request non-browser (tidak ada header Origin) seperti curl/backend
    if (!origin) {
      return callback(null, true);
    }
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Asal permintaan tidak diizinkan oleh CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(globalLimiter);

// Middleware untuk menyimpan raw body untuk verifikasi webhook signature.
// Webhook routes membutuhkan body mentah untuk HMAC/MD5 verification.
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.headers['content-type']?.includes('application/json')) {
    let data = '';
    req.setEncoding('utf8');
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      (req as any).rawBody = data;
      next();
    });
  } else {
    next();
  }
});

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Parser cookie sederhana (mengisi req.cookies) agar authenticateJWT
// bisa membaca cookie `token` tanpa dependensi cookie-parser.
app.use((_req: Request, res: Response, next: NextFunction) => {
  const cookies: Record<string, string> = {};
  const header = _req.headers.cookie;
  if (header) {
    for (const pair of header.split(';')) {
      const [key, ...valParts] = pair.split('=');
      if (key) {
        cookies[key.trim()] = valParts.join('=').trim();
      }
    }
  }
  (_req as any).cookies = cookies;
  next();
});

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', authenticateJWT, userRoutes);
app.use('/api/license', licenseRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/eas', eaRoutes);
app.use('/api/brokers', brokerRoutes);
app.use('/api/backtest', authenticateJWT, backtestRoutes);
app.use('/api/admin', authenticateJWT, adminRoutes);

// Error handler
app.use(errorHandler);

// Database connection test on startup
pool.query('SELECT NOW()')
  .then(() => {
    console.log('Database connected');
    app.listen(PORT, () => {
      console.log(`Backend running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Database connection failed:', err);
    process.exit(1);
  });

export default app;