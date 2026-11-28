import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePreferences } from '../i18n/preferences';

export interface PaginationBarProps {
  page: number;
  totalPages: number;
  total: number;
  pageSize?: number;
  currentCount?: number;
  noteVi?: string;
  noteEn?: string;
  noteZh?: string;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

function getVisiblePages(current: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p++) {
    pages.push(p);
  }
  if (right < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  totalPages,
  total,
  pageSize = 10,
  currentCount,
  noteVi,
  noteEn,
  noteZh,
  onPageChange,
  className = '',
}) => {
  const { tr } = usePreferences();
  const safeTotalPages = Math.max(1, totalPages || 1);
  const safePage = Math.min(Math.max(1, page || 1), safeTotalPages);
  const countOnPage = currentCount ?? Math.min(pageSize, Math.max(0, total - (safePage - 1) * pageSize));
  const start = total === 0 || countOnPage === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = total === 0 || countOnPage === 0 ? 0 : Math.min(total, start + countOnPage - 1);

  const summaryText =
    total === 0
      ? tr('Hiển thị 0 mục (10 mục/trang)', 'Showing 0 items (10/page)', '顯示 0 筆（每頁 10 筆）')
      : tr(
          `Hiển thị ${start}–${end} / ${total} mục (${pageSize}/trang)`,
          `Showing ${start}–${end} of ${total} (${pageSize}/page)`,
          `顯示第 ${start}–${end} 筆，共 ${total} 筆（每頁 ${pageSize} 筆）`
        );

  const extraNote = noteVi ? tr(noteVi, noteEn || noteVi, noteZh || noteVi) : '';
  const visiblePages = getVisiblePages(safePage, safeTotalPages);

  return (
    <div
      data-no-i18n
      className={`p-3.5 px-5 bg-slate-50/80 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-500 ${className}`}
    >
      <span className="font-medium text-center sm:text-left">
        {summaryText}
        {extraNote ? ` • ${extraNote}` : ''}
      </span>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label={tr('Trang trước', 'Previous page', '上一頁')}
          className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        {visiblePages.map((item, idx) =>
          item === 'ellipsis' ? (
            <span key={`el-${idx}`} className="px-1.5 text-slate-400 select-none">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              className={`min-w-[28px] h-7 px-2 flex items-center justify-center rounded-lg text-xs font-bold transition cursor-pointer ${
                item === safePage
                  ? 'pagination-btn-active bg-slate-900 text-white shadow-2xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label={tr('Trang sau', 'Next page', '下一頁')}
          className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
