import { useState } from "react";
import { getCountryFlagInfo } from "../../data/paises";

interface CountryBadgeProps {
  country: string;
  compact?: boolean;
  showLabel?: boolean;
  noTruncate?: boolean;
  variant?: "pill" | "inline";
}

export function CountryBadge({
  country,
  compact = false,
  showLabel = true,
  noTruncate = false,
  variant = "pill",
}: CountryBadgeProps) {
  const [imgErr, setImgErr] = useState(false);
  if (!country || country === "Não Informado" || country === "Não informado" || country === "-") {
    return null;
  }

  const info = getCountryFlagInfo(country) as { name: string; code: string; emoji: string } | null;
  if (!info) return null;

  const flagEl =
    info.code && info.code !== "un" && !imgErr ? (
      <img
        src={`https://flagcdn.com/20x15/${info.code}.png`}
        srcSet={`https://flagcdn.com/40x30/${info.code}.png 2x`}
        width={variant === "inline" ? 14 : 15}
        height={variant === "inline" ? 10 : 11}
        alt={info.name}
        loading="lazy"
        onError={() => setImgErr(true)}
        className="shrink-0 rounded-[2px] border border-black/15 object-cover"
      />
    ) : (
      <span className="text-xs leading-none">{info.emoji || "🌐"}</span>
    );

  if (variant === "inline") {
    return (
      <span
        title={`País de origem: ${info.name}`}
        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]"
      >
        {flagEl}
        {showLabel && (
          <span className={noTruncate ? "whitespace-nowrap" : "max-w-[120px] truncate"}>
            {info.name}
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      title={`País de origem: ${info.name}`}
      className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"
      }`}
    >
      {flagEl}
      {showLabel && (
        <span className={`${noTruncate ? "whitespace-nowrap" : "max-w-[140px] truncate"} font-medium`}>
          {info.name}
        </span>
      )}
    </span>
  );
}
