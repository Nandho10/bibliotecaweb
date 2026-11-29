import { useState } from "react";
import { getCountryFlagInfo } from "../../data/paises";

interface CountryBadgeProps {
  country: string;
  compact?: boolean;
  showLabel?: boolean;
  noTruncate?: boolean;
}

export function CountryBadge({
  country,
  compact = false,
  showLabel = true,
  noTruncate = false,
}: CountryBadgeProps) {
  const [imgErr, setImgErr] = useState(false);
  if (!country || country === "Não Informado" || country === "Não informado" || country === "-") {
    return null;
  }

  const info = getCountryFlagInfo(country) as { name: string; code: string; emoji: string } | null;
  if (!info) return null;

  return (
    <span
      title={`País de origem: ${info.name}`}
      className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"
      }`}
    >
      {info.code && info.code !== "un" && !imgErr ? (
        <img
          src={`https://flagcdn.com/20x15/${info.code}.png`}
          srcSet={`https://flagcdn.com/40x30/${info.code}.png 2x`}
          width={15}
          height={11}
          alt={info.name}
          loading="lazy"
          onError={() => setImgErr(true)}
          className="rounded-[2px] border border-black/15 object-cover"
        />
      ) : (
        <span className="text-xs leading-none">{info.emoji || "🌐"}</span>
      )}
      {showLabel && (
        <span className={`${noTruncate ? "whitespace-nowrap" : "max-w-[140px] truncate"} font-medium`}>
          {info.name}
        </span>
      )}
    </span>
  );
}
