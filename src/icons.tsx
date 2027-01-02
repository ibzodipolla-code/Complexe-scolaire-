import type { SVGProps } from 'react';

export type IconProps = SVGProps<SVGSVGElement> & {
  size?: number | string;
  strokeWidth?: number | string;
};

function baseProps({ size = 18, strokeWidth = 1.75, ...rest }: IconProps): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    ...rest,
  };
}

/* ---------- Dock mobile : nouveau menu hamburger sur mesure ---------- */

export function IconMenuDock({
  open = false,
  size = 20,
  strokeWidth = 1.9,
  ...rest
}: IconProps & { open?: boolean }) {
  if (open) {
    return (
      <svg {...baseProps({ size, strokeWidth: 2, ...rest })}>
        <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
      </svg>
    );
  }
  return (
    <svg {...baseProps({ size, strokeWidth, ...rest })}>
      <rect x="3" y="4.5" width="18" height="3.2" rx="1.6" fill="currentColor" fillOpacity="0.2" stroke="none" />
      <path d="M4 6h16" />
      <path d="M4 12h11.5" />
      <circle cx="19" cy="12" r="1.35" fill="currentColor" stroke="none" />
      <path d="M7.5 18H20" />
    </svg>
  );
}

/* ---------- Administration ---------- */

export function IconGauge(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="3.5" y="3.5" width="7.5" height="9" rx="2.2" fill="currentColor" fillOpacity="0.18" />
      <rect x="13" y="3.5" width="7.5" height="5.5" rx="2" />
      <rect x="13" y="11" width="7.5" height="9.5" rx="2.2" fill="currentColor" fillOpacity="0.12" />
      <rect x="3.5" y="14.5" width="7.5" height="6" rx="2" />
    </svg>
  );
}

export function IconAccountId(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <circle cx="9.5" cy="8" r="3.25" fill="currentColor" fillOpacity="0.18" />
      <path d="M3.5 19.2c.55-3.2 2.95-4.9 6-4.9s5.45 1.7 6 4.9" />
      <circle cx="17" cy="9.2" r="2.1" />
      <path d="M16.8 14.4c1.95.3 3.4 1.65 3.7 4.2" />
    </svg>
  );
}

export function IconInbox(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M4.5 13.5h4l1.5 2.2h4l1.5-2.2h4v5a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-5z"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <path d="M5.5 5.5h13l2 8v5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-5l2-8z" />
      <path d="M12 4.5v6.5M9.5 8.8 12 11.3l2.5-2.5" />
    </svg>
  );
}

export function IconMegaphone(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M17.5 4.8v12.4L9.2 14H5.5a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2h3.7l8.3-3.2z"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <path d="M17.5 4.8v12.4L9.2 14H5.5a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2h3.7l8.3-3.2z" />
      <path d="M7 14l1.4 5.2a1.2 1.2 0 0 0 2.3-.5L9.8 14.3" />
      <path d="M20.2 8.8a3.8 3.8 0 0 1 0 4.4" />
    </svg>
  );
}

export function IconGallery(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="3.5" y="5" width="15" height="12.5" rx="2.6" fill="currentColor" fillOpacity="0.14" />
      <path d="M7 19.5h11a2.5 2.5 0 0 0 2.5-2.5V8.5" />
      <circle cx="8.2" cy="9.4" r="1.3" fill="currentColor" stroke="none" />
      <path d="M4.2 15.2l3.8-3.4 2.8 2.4 2.8-2.8 4.2 3.8" />
    </svg>
  );
}

export function IconContactBook(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="5.5" y="3.5" width="14" height="17" rx="2.5" fill="currentColor" fillOpacity="0.15" />
      <path d="M3.8 7.5h3M3.8 12h3M3.8 16.5h3" />
      <circle cx="12.8" cy="10.2" r="2.1" />
      <path d="M9.6 15.8c.55-1.6 1.75-2.4 3.2-2.4s2.65.8 3.2 2.4" />
    </svg>
  );
}

export function IconTrashRestore(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M6.2 7.5h11.6l-.9 11.2a2 2 0 0 1-2 1.8H9.1a2 2 0 0 1-2-1.8L6.2 7.5z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path d="M4.5 7.5h15M9.5 7.5V5.2a1.2 1.2 0 0 1 1.2-1.2h2.6a1.2 1.2 0 0 1 1.2 1.2v2.3" />
      <path d="M10.2 11.2v5.3M13.8 11.2v5.3" />
    </svg>
  );
}

export function IconSetupSteps(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="3.5" y="4" width="17" height="16" rx="2.8" fill="currentColor" fillOpacity="0.14" />
      <path d="M7.5 9h9M7.5 13h9M7.5 17h5.5" />
      <circle cx="17" cy="17" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconBookStack(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path d="M5 4.8h12a2 2 0 0 1 2 2v11.7H7a2 2 0 0 0-2 2V4.8z" fill="currentColor" fillOpacity="0.16" />
      <path d="M5 18.5a2 2 0 0 1 2-2h12V6.8a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v11.7z" />
      <path d="M5 18.5A2 2 0 0 0 7 20.5h12" />
      <path d="M9 9.2h6.5M9 12.6h4.2" />
    </svg>
  );
}

/* ---------- Professeur ---------- */

export function IconDashboardSquares(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2.2" fill="currentColor" fillOpacity="0.2" />
      <rect x="13" y="3.5" width="7.5" height="7.5" rx="3.75" />
      <rect x="3.5" y="13" width="7.5" height="7.5" rx="2.2" />
      <path d="M13 16.8h7.5M16.75 13v7.5" />
    </svg>
  );
}

export function IconUsers(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path d="M12 4.2 3.5 8.5 12 12.8l8.5-4.3L12 4.2z" fill="currentColor" fillOpacity="0.18" />
      <path d="M6.5 10.6v4.6c0 1.6 2.45 3 5.5 3s5.5-1.4 5.5-3v-4.6" />
      <path d="M20.5 9.2v4.8" />
    </svg>
  );
}

export function IconBookCourse(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M5.5 4h11.5a2 2 0 0 1 2 2v13.5H7.2a2.2 2.2 0 0 0-1.7.8V4z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path d="M5.5 4h11.5a2 2 0 0 1 2 2v13.5H7.2a2.2 2.2 0 0 0-2.2 2V5.5A1.5 1.5 0 0 1 5.5 4z" />
      <path d="M5 17.5h14" />
      <path d="M10.5 4v6.5l2-1.4 2 1.4V4" />
    </svg>
  );
}

export function IconNotebook(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="5" y="4" width="14" height="16.5" rx="2.5" fill="currentColor" fillOpacity="0.14" />
      <path d="M9 3.5v2M15 3.5v2" />
      <path d="M8.8 10h6.4M8.8 13.8h4.2" />
      <path d="m13.6 16.4 1.2 1.2 2.4-2.6" />
    </svg>
  );
}

export function IconEvaluation(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="4.5" y="10.2" width="15" height="10" rx="2.8" fill="currentColor" fillOpacity="0.17" />
      <path d="M8.2 10.2V7.6a3.8 3.8 0 0 1 7.6 0v2.6" />
      <circle cx="12" cy="14.6" r="1.25" fill="currentColor" stroke="none" />
      <path d="M12 15.8v1.8" />
    </svg>
  );
}

export function IconFileCheck(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M6.5 3.5h7l4 4v12a1.8 1.8 0 0 1-1.8 1.8H6.5a1.8 1.8 0 0 1-1.8-1.8V5.3a1.8 1.8 0 0 1 1.8-1.8z"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path d="M13.5 3.5v4h4" />
      <path d="m8.8 14.3 2.1 2.1 4.3-4.5" />
    </svg>
  );
}

export function IconBell(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M6.2 15.8c0-2.5 1.1-3.2 1.4-6.1a4.4 4.4 0 0 1 8.8 0c.3 2.9 1.4 3.6 1.4 6.1H6.2z"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <path d="M12 3.4v1.4" />
      <path d="M4.8 16h14.4" />
      <path d="M10.1 18.7a2 2 0 0 0 3.8 0" />
    </svg>
  );
}

export function IconQuiz(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="4" y="4" width="16" height="16" rx="4.5" fill="currentColor" fillOpacity="0.16" />
      <path d="M9.6 9.4a2.5 2.5 0 0 1 4.7.9c0 1.4-1.8 1.9-2.2 2.9" />
      <circle cx="12" cy="16.3" r="1" fill="currentColor" stroke="none" />
      <path d="M16.5 6.8l.6 1.3 1.3.6-1.3.6-.6 1.3-.6-1.3-1.3-.6 1.3-.6z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* ---------- Élève ---------- */

export function IconSunrise(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M4.5 11.2 12 4.5l7.5 6.7V19a1.8 1.8 0 0 1-1.8 1.8H6.3A1.8 1.8 0 0 1 4.5 19v-7.8z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path d="M9.5 20.8v-5.6a2.5 2.5 0 0 1 5 0v5.6" />
    </svg>
  );
}

export function IconOpenBook(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M12 6.5c-2.2-1.4-5.2-1.8-8-1.2v12.5c2.8-.6 5.8-.2 8 1.2 2.2-1.4 5.2-1.8 8-1.2V5.3c-2.8-.6-5.8-.2-8 1.2z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path d="M12 6.5v12.5" />
      <path d="M6.4 9.5h3.2M14.4 9.5h3.2M14.4 13h2.6" />
    </svg>
  );
}

export function IconPaperPlane(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M20.2 4.2 3.8 10.6l6.1 2.7 2.7 6.2 7.6-15.3z"
        fill="currentColor"
        fillOpacity="0.17"
      />
      <path d="M9.9 13.3 20.2 4.2" />
    </svg>
  );
}

export function IconSpeaker(p: IconProps) {
  return <IconBell {...p} />;
}

/* ---------- Partagés ---------- */

export function IconSliders(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path d="M4.5 7h15M4.5 12h15M4.5 17h15" />
      <circle cx="9" cy="7" r="2.1" fill="currentColor" fillOpacity="0.22" />
      <circle cx="15.2" cy="12" r="2.1" fill="currentColor" fillOpacity="0.22" />
      <circle cx="10.5" cy="17" r="2.1" fill="currentColor" fillOpacity="0.22" />
    </svg>
  );
}

export function IconChat(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M4.5 6.2A2.7 2.7 0 0 1 7.2 3.5h9.6a2.7 2.7 0 0 1 2.7 2.7v6.6a2.7 2.7 0 0 1-2.7 2.7H10l-4.2 3.6v-3.6h-.1A2.7 2.7 0 0 1 3 12.8V6.2h1.5z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path d="M8 8.7h7.8M8 11.8h4.8" />
    </svg>
  );
}

export function IconMail(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.6" fill="currentColor" fillOpacity="0.15" />
      <path d="m4.5 7.2 6.4 4.6a1.9 1.9 0 0 0 2.2 0l6.4-4.6" />
    </svg>
  );
}

/* ---------- Site public & utilitaires ---------- */

export function IconHome(p: IconProps) {
  return <IconSunrise {...p} />;
}

export function IconShieldCheck(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M12 3.5 5 6.2v5.4c0 4.6 3 8.1 7 9.4 4-1.3 7-4.8 7-9.4V6.2l-7-2.7z"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <path d="m9.2 12 2 2 3.8-4" />
    </svg>
  );
}

export function IconGraduation(p: IconProps) {
  return <IconUsers {...p} />;
}

export function IconNewspaper(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="4" y="4.5" width="13.5" height="15" rx="2.2" fill="currentColor" fillOpacity="0.15" />
      <path d="M17.5 8.5h2a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2h-1" />
      <path d="M7.5 8.8h6.5M7.5 12.2h6.5M7.5 15.6h4.2" />
    </svg>
  );
}

export function IconPhotoStack(p: IconProps) {
  return <IconGallery {...p} />;
}

export function IconPinPhone(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path
        d="M6.6 4.2h3.1l1.4 3.6-1.9 1.6a11.5 11.5 0 0 0 5.4 5.4l1.6-1.9 3.6 1.4v3.1a1.8 1.8 0 0 1-2 1.8A14.5 14.5 0 0 1 4.8 6.2a1.8 1.8 0 0 1 1.8-2z"
        fill="currentColor"
        fillOpacity="0.16"
      />
    </svg>
  );
}

export function IconCalcSmall(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <rect x="5" y="3.5" width="14" height="17" rx="2.5" fill="currentColor" fillOpacity="0.15" />
      <rect x="8" y="6.2" width="8" height="3.2" rx="1" />
      <path d="M8.5 12.8h1.5M12 12.8h3.5M8.5 16.4h1.5M12 16.4h3.5" />
    </svg>
  );
}

export function IconExit(p: IconProps) {
  return (
    <svg {...baseProps(p)}>
      <path d="M10 4.5H6.5A2 2 0 0 0 4.5 6.5v11a2 2 0 0 0 2 2H10" />
      <path d="M15 8.5 19.2 12 15 15.5M10 12h9" />
    </svg>
  );
}
