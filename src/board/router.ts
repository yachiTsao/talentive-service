import { Router, Request, Response } from 'express';
import { requireApiKey } from '../middleware/auth';
import { AppError } from '../utils/appError';
import { isValidJobId } from '../utils/id';
import { parseCardPatch, parseJobSnapshot } from '../utils/validateBoard';
import { addCard, loadCards, removeCard, updateCard } from './store';

const router = Router();

const INVALID_ID_MESSAGE = 'id 格式不合法，須為 8 碼十六進位字串（[0-9a-f]{8}）';

function sendError(res: Response, err: unknown): Response {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ ok: false, error: err.message });
  }
  return res.status(500).json({ ok: false, error: '伺服器錯誤' });
}

// GET /board — 全部卡片
router.get('/', (_req: Request, res: Response) => {
  try {
    return res.status(200).json({ ok: true, data: loadCards() });
  } catch (err: unknown) {
    return sendError(res, err);
  }
});

// POST /board/cards — 加入看板；已存在時回 409 並帶回既有卡片
router.post('/cards', requireApiKey, async (req: Request, res: Response) => {
  const parsed = parseJobSnapshot(req.body);
  if (!parsed.ok) return res.status(400).json({ ok: false, error: parsed.error });
  try {
    const { card, created } = await addCard(parsed.value, new Date().toISOString());
    if (!created) return res.status(409).json({ ok: false, error: '職缺已在看板上', data: card });
    return res.status(201).json({ ok: true, data: card });
  } catch (err: unknown) {
    return sendError(res, err);
  }
});

// PATCH /board/cards/:id — 更新狀態或備註
router.patch('/cards/:id', requireApiKey, async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidJobId(id)) return res.status(400).json({ ok: false, error: INVALID_ID_MESSAGE });
  const parsed = parseCardPatch(req.body);
  if (!parsed.ok) return res.status(400).json({ ok: false, error: parsed.error });
  try {
    const card = await updateCard(id, parsed.value, new Date().toISOString());
    return res.status(200).json({ ok: true, data: card });
  } catch (err: unknown) {
    return sendError(res, err);
  }
});

// DELETE /board/cards/:id — 移除卡片（冪等）
router.delete('/cards/:id', requireApiKey, async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidJobId(id)) return res.status(400).json({ ok: false, error: INVALID_ID_MESSAGE });
  try {
    await removeCard(id);
    return res.status(200).json({ ok: true });
  } catch (err: unknown) {
    return sendError(res, err);
  }
});

export default router;
