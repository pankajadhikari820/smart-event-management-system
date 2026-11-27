import React from 'react';
import { Button } from './Button';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 rounded-2xl border border-dashed border-[#D3CCC0] dark:border-[#2A2F2A] bg-white/70 dark:bg-[#181B18]/60">
      <div className="w-11 h-11 rounded-xl bg-[#F3EFE9] dark:bg-[#202420] text-[#1F4A38] dark:text-[#86C4A6] flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-sm font-semibold font-display text-[#1C1E1C] dark:text-[#F2EFE9]">{title}</h3>
      <p className="text-xs text-[#5C615C] dark:text-[#A1A69F] mt-1.5 max-w-sm leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
