/** The Bouncer mark: a door, and the lattice that guards it. */
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M7 29V12.5C7 7.25 11 3 16 3s9 4.25 9 9.5V29" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M3 29h26" stroke="currentColor" strokeWidth="3" />
      <g fill="#d7ff3a">
        <circle cx="12.5" cy="14" r="1.9" />
        <circle cx="19.5" cy="14" r="1.9" />
        <circle cx="16" cy="19.5" r="1.9" />
        <circle cx="12.5" cy="25" r="1.9" />
        <circle cx="19.5" cy="25" r="1.9" />
      </g>
    </svg>
  );
}
