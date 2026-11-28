// A soft wavy edge, coloured with the text colour (e.g. "text-bubblegum/25").
export function Wave({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1200 40" preserveAspectRatio="none" className={className} aria-hidden>
      <path
        d="M0 40 V20 C 100 0 200 0 300 20 S 500 40 600 20 S 800 0 900 20 S 1100 40 1200 20 V40 Z"
        fill="currentColor"
      />
    </svg>
  );
}
