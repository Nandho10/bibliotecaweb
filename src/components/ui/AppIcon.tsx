import acervoIcon from "../../assets/icons/acervo.png";
import cadastroIcon from "../../assets/icons/cadastro.png";
import estatisticasIcon from "../../assets/icons/estatisticas.png";
import explorarIcon from "../../assets/icons/explorar.png";
import progressoIcon from "../../assets/icons/progresso.png";

export type AppIconName = "acervo" | "cadastro" | "estatisticas" | "explorar" | "progresso";

const ICON_MAP: Record<AppIconName, string> = {
  acervo: acervoIcon,
  cadastro: cadastroIcon,
  estatisticas: estatisticasIcon,
  explorar: explorarIcon,
  progresso: progressoIcon,
};

const SIZE_MAP: Record<"xs" | "sm" | "md" | "lg" | "xl" | "2xl", string> = {
  xs: "h-[18px] w-[18px]",
  sm: "h-5 w-5",
  md: "h-6 w-6",
  lg: "h-9 w-9",
  xl: "h-10 w-10",
  "2xl": "h-12 w-12",
};

interface AppIconProps {
  name: AppIconName;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
  alt?: string;
  className?: string;
}

export function AppIcon({ name, size = "sm", alt = "", className = "" }: AppIconProps) {
  const decorative = alt === "";
  return (
    <img
      src={ICON_MAP[name]}
      alt={alt}
      aria-hidden={decorative ? true : undefined}
      decoding="async"
      draggable={false}
      className={`shrink-0 rounded-[24%] object-cover select-none shadow-[0_1px_3px_rgba(15,20,25,0.16)] ring-1 ring-black/8 dark:ring-white/15 ${SIZE_MAP[size]} ${className}`}
    />
  );
}
