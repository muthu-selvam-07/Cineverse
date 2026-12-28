interface BrandLogoProps {
  subtitle?: string;
  compact?: boolean;
  className?: string;
}

export function BrandLogo({
  subtitle,
  compact = false,
  className = '',
}: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-3 select-none ${className}`}>
      {/* Custom geometric cinema aperture frame in espresso & burgundy */}
      <svg
        width={compact ? 28 : 32}
        height={compact ? 28 : 32}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="2" y="5" width="24" height="18" rx="2.5" stroke="#25211E" strokeWidth="1.5" />
        <line x1="2" y1="9.25" x2="26" y2="9.25" stroke="rgba(189,128,104,0.55)" strokeWidth="1.1" />
        <line x1="2" y1="18.75" x2="26" y2="18.75" stroke="rgba(189,128,104,0.55)" strokeWidth="1.1" />
        <path d="M12 11.4L17.4 14L12 16.6V11.4Z" fill="#873B45" />
      </svg>
      <span className="flex flex-col leading-none">
        <span
          className={`whitespace-nowrap font-serif font-semibold text-[#25211E] ${
            compact
              ? 'text-[17px] tracking-[0.14em]'
              : 'text-[16px] tracking-[0.11em] sm:text-[20px] sm:tracking-[0.16em]'
          }`}
        >
          CINEVERSE
        </span>
        {subtitle && (
          <span className="mt-1 font-sans text-[10px] font-semibold uppercase tracking-[0.18em] text-[#873B45]">
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
