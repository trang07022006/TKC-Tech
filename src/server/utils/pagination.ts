export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 500;

export interface PaginationParams {
  page: number;
  limit: number;
  offset: number;
  /** Optional keyset cursor (`id < cursor`) for O(log N) constant-time deep pagination */
  cursor?: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  nextCursor?: number | null;
}

export function parsePagination(
  getQuery: (key: string) => string | number | undefined,
  defaultLimit = DEFAULT_PAGE_SIZE,
  maxLimit = MAX_PAGE_SIZE
): PaginationParams {
  const rawPage = Number(getQuery('page'));
  const rawLimit = Number(getQuery('limit'));
  const rawCursor = Number(getQuery('cursor') ?? getQuery('before_id'));
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(maxLimit, Math.floor(rawLimit))
      : defaultLimit;
  const offset = (page - 1) * limit;
  const cursor = Number.isFinite(rawCursor) && rawCursor >= 1 ? Math.floor(rawCursor) : undefined;
  return { page, limit, offset, cursor };
}

export function buildPaginationMeta(
  total: number,
  page: number,
  limit: number,
  nextCursor?: number | null
): PaginationMeta {
  const safeTotal = Math.max(0, Number(total) || 0);
  const totalPages = Math.max(1, Math.ceil(safeTotal / limit));
  const clampedPage = Math.min(Math.max(1, page), totalPages);
  const meta: PaginationMeta = {
    page: clampedPage,
    limit,
    total: safeTotal,
    totalPages,
    hasNextPage: clampedPage < totalPages,
    hasPrevPage: clampedPage > 1,
  };
  if (nextCursor !== undefined) {
    meta.nextCursor = nextCursor;
  }
  return meta;
}
