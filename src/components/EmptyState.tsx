import React from 'react';
import { Film } from 'lucide-react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  eyebrow?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  compact?: boolean;
}

export function EmptyState({
  icon,
  eyebrow,
  title,
  description,
  action,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={`cv-card flex flex-col items-center justify-center text-center ${
        compact ? 'px-6 py-12' : 'px-8 py-20'
      }`}
    >
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-[#DED3C6] bg-[#EDE4D8] text-[#873B45]">
        {icon ?? <Film className="h-6 w-6" strokeWidth={1.6} />}
      </div>
      {eyebrow && (
        <span className="mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#873B45]">
          {eyebrow}
        </span>
      )}
      <h3 className="font-serif text-3xl font-medium leading-tight tracking-tight text-[#25211E]">
        {title}
      </h3>
      <p className="mt-3 max-w-lg text-[16px] leading-relaxed text-[#766D65]">
        {description}
      </p>
      {action && (
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">{action}</div>
      )}
    </div>
  );
}
