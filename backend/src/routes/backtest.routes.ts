import { Router } from 'express';
import multer from 'multer';
import {
  uploadBacktest,
  getBacktestResult,
  getMyBacktests,
} from '../controllers/backtest.controller';
import { authenticateJWT } from '../middleware/auth';

const router = Router();
router.use(authenticateJWT);

// Konfigurasi multer untuk upload file HTML backtest
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'text/html' || file.originalname.endsWith('.html')) {
      cb(null, true);
    } else {
      cb(new Error('Hanya file HTML yang diizinkan'));
    }
  },
});

router.post('/upload', upload.single('file'), uploadBacktest);
router.get('/:id/result', getBacktestResult);
router.get('/', getMyBacktests);

export default router;