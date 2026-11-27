import React from 'react';

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="cems-card overflow-hidden">
      <div className="p-4 border-b border-[#E5E0D8] dark:border-[#2A2F2A] flex items-center justify-between gap-4">
        <div className="h-9 w-56 bg-[#F3EFE9] dark:bg-[#202420] rounded-lg animate-pulse" />
        <div className="h-9 w-28 bg-[#F3EFE9] dark:bg-[#202420] rounded-lg animate-pulse" />
      </div>
      <div className="divide-y divide-[#E5E0D8] dark:divide-[#2A2F2A]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="h-4 w-44 bg-[#F3EFE9] dark:bg-[#202420] rounded animate-pulse" />
            <div className="h-4 w-28 bg-[#F3EFE9] dark:bg-[#202420] rounded animate-pulse hidden sm:block" />
            <div className="h-6 w-20 bg-[#F3EFE9] dark:bg-[#202420] rounded animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}
