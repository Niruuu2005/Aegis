/**
 * Pagination & Table Controls
 * Swiss editorial / Linear aesthetic: --line divider, --surface / --raised background,
 * ghost buttons with 1px --line-strong border, mono numbers, 4px radius, 120ms transitions.
 */

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Pagination as PaginationType } from '../../types';

interface PaginationProps {
  pagination?: PaginationType;
  currentPage: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
  pageSize?: number;
}

export const Pagination: React.FC<PaginationProps> = ({
  pagination,
  currentPage,
  onPageChange,
  totalItems = 0,
  pageSize = 50,
}) => {
  const total = pagination?.total ?? totalItems;
  const limit = pagination?.limit ?? pageSize;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  if (total === 0) return null;

  const startIdx = (currentPage - 1) * limit + 1;
  const endIdx = Math.min(currentPage * limit, total);

  return (
    <div className="flex items-center justify-between px-4 py-2.5 border-t border-line bg-surface text-xs font-mono text-muted">
      <div>
        Showing <span className="font-medium text-fg tabular-nums">{startIdx}</span> to{' '}
        <span className="font-medium text-fg tabular-nums">{endIdx}</span> of{' '}
        <span className="font-medium text-fg tabular-nums">{total}</span> entries
      </div>
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="p-1 rounded-[4px] border border-line-strong text-fg hover:bg-raised disabled:opacity-30 disabled:cursor-not-allowed transition"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="px-2 py-0.5 text-[11px] text-muted">
          <span className="text-fg tabular-nums">{currentPage}</span> / <span className="tabular-nums">{totalPages}</span>
        </span>
        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="p-1 rounded-[4px] border border-line-strong text-fg hover:bg-raised disabled:opacity-30 disabled:cursor-not-allowed transition"
          aria-label="Next page"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
