type Props = {
  size?: number;
  className?: string;
};

/** Simple white-outline mark: haptic ripples */
export function HapticDesignerMark({ size = 26, className }: Props) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" />
      <circle
        cx="12"
        cy="12"
        r="7.2"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.72"
      />
      <circle
        cx="12"
        cy="12"
        r="10.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.42"
      />
    </svg>
  );
}