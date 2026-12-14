import { Router } from 'express';
import { listEas, getEaBySlug } from '../controllers/ea.controller';

const router = Router();

// Endpoint publik (tanpa autentikasi) untuk katalog & detail EA.
router.get('/', listEas);
router.get('/:slug', getEaBySlug);

export default router;
