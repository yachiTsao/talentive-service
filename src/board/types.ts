export const BOARD_STATUSES = ['interested', 'applied', 'interviewing', 'offered', 'closed'] as const;

export type BoardStatus = (typeof BOARD_STATUSES)[number];

export const BOARD_NOTES_MAX_LENGTH = 2000;

/** 加入看板當下的職缺快照，與爬取資料脫鉤。 */
export interface BoardJobSnapshot {
  title: string;
  company: string;
  location: string;
  salary: string;
  url: string;
  source: string;
}

export interface BoardStatusChange {
  status: BoardStatus;
  at: string; // ISO 8601 UTC
}

export interface BoardCard {
  id: string; // = generateId(job.url)
  job: BoardJobSnapshot;
  status: BoardStatus;
  notes: string;
  history: BoardStatusChange[]; // 第一筆是加入看板
  createdAt: string;
  updatedAt: string;
}

export interface BoardCardPatch {
  status?: BoardStatus;
  notes?: string;
}
