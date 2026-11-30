// Outline's mark: the app icon's tile and page with an outline's three lines, in the ochre of
// the theme. The same drawing as assets/app-icon.svg, without its margin.
export function Mark(props: { className?: string }) {
  return (
    <svg viewBox="100 100 824 824" aria-hidden className={props.className}>
      <rect x="100" y="100" width="824" height="824" rx="185.4" fill="var(--brand)" />
      <rect
        x="256.56"
        y="256.56"
        width="510.88"
        height="510.88"
        rx="85.828"
        fill="var(--primary-foreground)"
      />
      <path
        d="M382 417 L572 417 M462 512 L642 512 M462 607 L592 607"
        stroke="var(--brand)"
        strokeWidth="57.68"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
