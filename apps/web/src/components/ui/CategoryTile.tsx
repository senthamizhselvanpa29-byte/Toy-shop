import { cn } from "@/lib/cn";
import { bgColor, isThemeColor } from "./colors";

type CategoryTileProps = {
  name: string;
  icon: string;
  color: string;
  // A small line under the name, such as "12 toys".
  caption?: string;
  className?: string;
};

export function CategoryTile({ name, icon, color, caption, className }: CategoryTileProps) {
  return (
    <div
      className={cn(
        isThemeColor(color) ? bgColor[color] : "bg-sunshine",
        "confetti-dots relative flex flex-col items-center gap-2 overflow-hidden rounded-bubble px-4 py-6 font-heading text-lg text-ink shadow-soft transition-transform hover:-translate-y-1",
        className,
      )}
    >
      <span
        className="flex size-16 items-center justify-center rounded-full bg-white/75 text-4xl shadow-[0_4px_0_rgb(43_42_76_/_0.1)] transition-transform group-hover:scale-110 group-hover:rotate-6"
        aria-hidden
      >
        {icon}
      </span>
      <span className="text-center leading-tight">{name}</span>
      {caption && <span className="-mt-1 font-body text-sm font-bold text-ink/70">{caption}</span>}
    </div>
  );
}
