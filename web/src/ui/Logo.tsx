// The "La Maîtresse Décolle" badge — the same drawing as templates/logo.html in the Python app.
export function Logo({ size = 96 }: { size?: number }) {
  return (
    <svg class="logo-badge" width={size} height={size} viewBox="0 0 200 200" role="img" aria-label="La Maîtresse Décolle">
      <defs>
        <path id="logo-top" d="M 24,100 A 76,76 0 0,1 176,100" />
        <path id="logo-bottom" d="M 9,100 A 91,91 0 0,0 191,100" />
      </defs>
      <circle cx="100" cy="100" r="98" fill="var(--logo-pink)" />
      <circle cx="100" cy="100" r="66" fill="none" stroke="var(--logo-ink)" stroke-width="1.6" />
      <g fill="var(--logo-ink)" font-family="Georgia, 'Times New Roman', serif">
        <text font-size="19" letter-spacing="3.5">
          <textPath href="#logo-top" startOffset="50%" text-anchor="middle">LA MAITRESSE</textPath>
        </text>
        <text font-size="19" letter-spacing="4">
          <textPath href="#logo-bottom" startOffset="50%" text-anchor="middle">DÉCOLLE</textPath>
        </text>
        <circle cx="20" cy="100" r="3" />
        <circle cx="180" cy="100" r="3" />
        {/* the small rocket after DÉCOLLE, taking off up and to the right */}
        <g transform="translate(163 148) rotate(45) scale(0.9) translate(-12 -12)" fill="none" stroke="var(--logo-ink)"
           stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2c3 2.5 4.5 6 4.5 10l-1.5 4.5h-6L7.5 12C7.5 8 9 4.5 12 2z" />
          <circle cx="12" cy="9" r="1.6" />
          <path d="M7.8 12.5 5 15.5l3.5 1" />
          <path d="M16.2 12.5 19 15.5l-3.5 1" />
          <path d="M10.5 19.5 12 22.5l1.5-3" />
        </g>
        {/* Didot (on every Mac) is the closest to the original thin monogram; Georgia elsewhere */}
        <text x="100" y="124" font-size="68" text-anchor="middle" letter-spacing="-10" font-weight="300"
              font-family="Didot, 'Bodoni 72', Georgia, serif">JP</text>
      </g>
    </svg>
  );
}
