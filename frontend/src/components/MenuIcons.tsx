type IconProps = { className?: string };

export function IconImport({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 2l5 5h-5V4zM8 13h2v5H8v-5zm4-3h2v8h-2v-8zm4 1h2v7h-2v-7z"
      />
    </svg>
  );
}

export function IconSync({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46A7.93 7.93 0 0 0 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74A7.93 7.93 0 0 0 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z"
      />
    </svg>
  );
}

export function IconCards({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M4 4h7v10H4V4zm9 0h7v7h-7V4zM4 16h7v4H4v-4zm9 3h7v1h-7v-1z"
      />
    </svg>
  );
}

/** “All” media types — select-all / everything glyph. */
export function IconAll({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M3 5h2V3H3v2zm4 16h14v-2H7v2zM3 9h2V7H3v2zm0 4h2v-2H3v2zm0 4h2v-2H3v2zm0 4h2v-2H3v2zM7 5h14V3H7v2zm0 4h14V7H7v2zm0 4h14v-2H7v2zm0 4h14v-2H7v2z"
      />
    </svg>
  );
}

export function IconList({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M4 6h2.2v2.2H4V6zm4.2 0H20v2.2H8.2V6zM4 10.9h2.2v2.2H4v-2.2zm4.2 0H20v2.2H8.2v-2.2zM4 15.8h2.2V18H4v-2.2zm4.2 0H20V18H8.2v-2.2z"
      />
    </svg>
  );
}

export function IconSearch({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"
      />
    </svg>
  );
}

export function IconCardLandscape({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <rect
        x="3"
        y="7"
        width="18"
        height="10"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
    </svg>
  );
}

export function IconCardCover({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <rect
        x="5"
        y="5"
        width="14"
        height="14"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
    </svg>
  );
}

export function IconCardPortrait({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <rect
        x="7"
        y="3"
        width="10"
        height="18"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
    </svg>
  );
}

export function IconCardBanner({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <rect
        x="2"
        y="8"
        width="20"
        height="8"
        rx="1.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
    </svg>
  );
}

/** Vinyl shelf — plank + upright spines. */
export function IconCardShelf({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        d="M3 19h18"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M5 19V8M9 19V6M13 19V9M17 19V7M20 19V10"
      />
    </svg>
  );
}

export function IconCardRound({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <circle
        cx="12"
        cy="12"
        r="7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
    </svg>
  );
}

export function IconCardIcons({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <rect
        x="4"
        y="4"
        width="7"
        height="7"
        rx="1.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <rect
        x="13"
        y="4"
        width="7"
        height="7"
        rx="1.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <rect
        x="4"
        y="13"
        width="7"
        height="7"
        rx="1.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <rect
        x="13"
        y="13"
        width="7"
        height="7"
        rx="1.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
    </svg>
  );
}

export function IconCardBadge({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <rect
        x="5"
        y="5"
        width="14"
        height="14"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <circle
        cx="12"
        cy="12"
        r="3.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
    </svg>
  );
}

export function IconFolder({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"
      />
    </svg>
  );
}

export function IconSettings({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96a7.02 7.02 0 0 0-1.63-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.63.94l-2.39-.96a.493.493 0 0 0-.59.22L2.74 8.87a.48.48 0 0 0 .12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.04.71 1.63.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.63-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.49.49 0 0 0-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 15.6 12 3.6 3.6 0 0 1 12 15.6z"
      />
    </svg>
  );
}

export function IconAddArtist({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4zM19 8h-2V6h-2v2h-2v2h2v2h2v-2h2V8z"
      />
    </svg>
  );
}

export function IconManageArtists({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm6.5 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 13c-3.34 0-7 1.67-7 4.5V20h9.35a6.5 6.5 0 0 1-.35-2c0-1.9.82-3.61 2.13-4.8A13.3 13.3 0 0 0 9 13zm9.6 1.55-1.1-.64-.9 1.56h-1.8v1.27l-1.1.63.9 1.56-.9 1.56 1.1.64V22h1.8l.9 1.56 1.1-.64.9-1.56h1.8v-1.27l1.1-.64-.9-1.56.9-1.56-1.1-.63v-1.27h-1.8l-.9-1.56-1.1.64-.9 1.56h-1.8v1.27l-1.1.64.9 1.56-.9 1.56zm-.55 4.9a1.55 1.55 0 1 1 0-3.1 1.55 1.55 0 0 1 0 3.1z"
      />
    </svg>
  );
}

export function IconTheme({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.403 5.403 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z"
      />
    </svg>
  );
}

export function IconCheck({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path fill="currentColor" d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" />
    </svg>
  );
}

/** Circular arrow — reset / restore defaults. */
export function IconReset({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M12 5V2L8 6l4 4V7c2.76 0 5 2.24 5 5a5 5 0 0 1-8.66 3.54l-1.42 1.42A7 7 0 0 0 19 12c0-3.87-3.13-7-7-7zm-5 2.46L5.12 8.88A7 7 0 0 0 5 12c0 3.87 3.13 7 7 7v3l4-4-4-4v3a5 5 0 0 1-5-5c0-.7.14-1.36.4-1.96z"
      />
    </svg>
  );
}

export function IconTrophy({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="48" height="48" aria-hidden>
      <path
        fill="currentColor"
        d="M18 2h-2V1H8v1H6c-1.1 0-2 .9-2 2v2c0 2.28 1.53 4.19 3.6 4.78.72 2.09 2.4 3.67 4.4 4.05V17H9v2h6v-2h-3v-2.17c2-.38 3.68-1.96 4.4-4.05C18.47 10.19 20 8.28 20 6V4c0-1.1-.9-2-2-2zM6 6V4h2v4.82C6.84 8.4 6 7.3 6 6zm12 0c0 1.3-.84 2.4-2 2.82V4h2v2zM8 20h8v2H8z"
      />
    </svg>
  );
}

export function IconSquare({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <rect
        x="5"
        y="5"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        rx="1"
      />
    </svg>
  );
}

export function IconSwitchProfile({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5C15 14.17 10.33 13 8 13zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"
      />
    </svg>
  );
}

/** Door + arrow — exit / leave profile. */
export function IconExit({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M10.09 15.59L11.5 17l5-5-5-5-1.41 1.41L12.67 11H3v2h9.67l-2.58 2.59zM19 3H5c-1.11 0-2 .9-2 2v4h2V5h14v14H5v-4H3v4c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"
      />
    </svg>
  );
}

export function IconContinueArrow({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <path
        fill="currentColor"
        d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8-8-8z"
      />
    </svg>
  );
}

export function IconEditProfile({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z"
      />
    </svg>
  );
}

export function IconLineup({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5C15 14.17 10.33 13 8 13zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"
      />
    </svg>
  );
}

/** Calendar / ticket stub — Live Shows “By Show” view. */
export function IconByShow({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-2 .9-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zM7 12h5v5H7v-5z"
      />
    </svg>
  );
}

/** Single person — Live Shows “By Artist” view. */
export function IconByArtist({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"
      />
    </svg>
  );
}

export function IconCamera({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 12.5A2.5 2.5 0 1 0 12 7.5a2.5 2.5 0 0 0 0 5zm7-5.5h-1.42l-.83-2H9.25L8.42 7H7c-1.1 0-2 .9-2 2v9c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2zm0 11H7V9h12v9z"
      />
    </svg>
  );
}

/** FileStack module mark — stacked documents. */
export function IconMediaFiles({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M6 4h7l4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm7 1.5V9h3.5L13 5.5zM8 12h8v1.5H8V12zm0 3h6v1.5H8V15z"
        opacity="0.55"
      />
      <path
        fill="currentColor"
        d="M8 2h7l4 4v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 1.5V7h3.5L15 3.5zM10 10h8v1.5h-8V10zm0 3h6v1.5h-6V13z"
      />
    </svg>
  );
}

/** HobbyStack module mark — marbles / cube, distinct from PhotoStack camera. */
/** HobbyStack module mark — star. */
export function IconMediaHobbies({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 2.5 14.9 9h6.6l-5.3 4 2 6.5L12 15.8 5.8 19.5l2-6.5L2.5 9h6.6L12 2.5z"
      />
    </svg>
  );
}

export function IconLinks({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M3.9 12a5 5 0 0 1 5-5h3v2H8.9a3 3 0 1 0 0 6h3v2h-3a5 5 0 0 1-5-5zm7.1 0a5 5 0 0 1 5-5h3v2h-3a3 3 0 1 0 0 6h3v2h-3a5 5 0 0 1-5-5zm-2 0h4v2h-4v-2z"
      />
    </svg>
  );
}

/** External / Exclusive link — chain with outbound arrow. */
export function IconExternalLink({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M14 3h7v7h-2V6.41l-9.29 9.3-1.42-1.42 9.3-9.29H14V3zM5 5h6v2H7v10h10v-4h2v6H5V5z"
      />
    </svg>
  );
}

/** Add Exclusive link menu glyph. */
export function IconAddLink({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M3.9 12a5 5 0 0 1 5-5h2.1v2H8.9a3 3 0 1 0 0 6H11v2H8.9a5 5 0 0 1-5-5zm7.1 0h2v2h-2v-2zm3.5-5H17v2.1h2.1V11H21V8.9h2.1V7H21V4.9h-2.1V7h-2.1V4.9h-2.1V7zM13 13h3v2h-3a3 3 0 0 1 0-6h1.5v2H13a1 1 0 0 0 0 2z"
      />
    </svg>
  );
}

export function IconPencil({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z"
      />
    </svg>
  );
}

export function IconFileTags({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M20.59 12.59l-7.17 7.17a2 2 0 0 1-2.83 0L2 11.17V4h7.17a2 2 0 0 1 1.41.59l8.59 8.59a2 2 0 0 1 0 2.83zM5.5 5A1.5 1.5 0 1 0 5.5 8 1.5 1.5 0 0 0 5.5 5z"
      />
      <path
        fill="currentColor"
        d="M8 10h9v1.25H8V10zm0 2.75h6.5v1.25H8V12.75z"
      />
    </svg>
  );
}

export function IconMetadata({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 3c1.93 0 3.5 1.57 3.5 3.5S13.93 13 12 13s-3.5-1.57-3.5-3.5S10.07 6 12 6zm7 13H5v-.23c0-.62.28-1.2.76-1.58C7.47 15.82 9.64 15 12 15s4.53.82 6.24 2.19c.48.38.76.97.76 1.58V19z"
      />
    </svg>
  );
}

export function IconDownload({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z"
      />
    </svg>
  );
}

export function IconDoc({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm1 7V3.5L18.5 9H15zM8 13h8v1.5H8V13zm0 3h8v1.5H8V16zm0-6h5v1.5H8V10z"
      />
    </svg>
  );
}

export function IconEye({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M12 5c-5 0-9.27 3.11-11 7 1.73 3.89 6 7 11 7s9.27-3.11 11-7c-1.73-3.89-6-7-11-7zm0 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"
      />
    </svg>
  );
}

export function IconEyeOff({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M12 6a9.77 9.77 0 0 1 8.82 5.5 9.56 9.56 0 0 1-2.34 3.21l1.42 1.42A11.6 11.6 0 0 0 23 11.5C21.27 7.61 17 4.5 12 4.5c-1.4 0-2.73.25-3.96.7l1.57 1.57c.77-.18 1.57-.27 2.39-.27zM2.71 3.29 1.29 4.71l3.05 3.05A11.7 11.7 0 0 0 1 11.5C2.73 15.39 7 18.5 12 18.5c1.52 0 2.97-.28 4.3-.78l3.99 3.99 1.41-1.41L2.71 3.29zM12 16.5c-3.03 0-5.74-1.62-7.39-4.2a9.4 9.4 0 0 1 2.52-2.74l1.6 1.6A5 5 0 0 0 12 17a4.96 4.96 0 0 0 3.34-1.28l1.5 1.5c-1.4.82-3.06 1.28-4.84 1.28zm.7-6.91 2.71 2.71c.05-.19.09-.39.09-.6a3 3 0 0 0-2.8-2.11z"
      />
    </svg>
  );
}

export function IconTrackData({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6zM4 19h16v2H4v-2z"
      />
    </svg>
  );
}

/** Audio waveform bars (Tracks submenu). */
export function IconAudio({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M3 10h2v4H3v-4zm4-3h2v10H7V7zm4-4h2v18h-2V3zm4 4h2v10h-2V7zm4 3h2v4h-2v-4z"
      />
    </svg>
  );
}

export function IconLyrics({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"
      />
    </svg>
  );
}

export function IconVideo({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M21 6.5a1.5 1.5 0 0 0-1.45-1.1C17.9 5 12 5 12 5s-5.9 0-7.55.4A1.5 1.5 0 0 0 3 6.5 26 26 0 0 0 2.5 12 26 26 0 0 0 3 17.5 1.5 1.5 0 0 0 4.45 18.6C6.1 19 12 19 12 19s5.9 0 7.55-.4a1.5 1.5 0 0 0 1.45-1.1A26 26 0 0 0 21.5 12 26 26 0 0 0 21 6.5zM10 15.5v-7l6 3.5-6 3.5z"
      />
    </svg>
  );
}

export function IconAbout({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"
      />
    </svg>
  );
}

export function IconEditRelease({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm1 7V3.5L18.5 9H15zM8 13h8v2H8v-2zm0 4h8v2H8v-2z"
      />
    </svg>
  );
}

export function IconPlus({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path fill="currentColor" d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z" />
    </svg>
  );
}

export function IconSpotify({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.17 14.27c-.16.26-.5.34-.76.18-2.09-1.28-4.72-1.57-7.82-.86-.3.07-.59-.12-.66-.41a.553.553 0 0 1 .41-.66c3.41-.78 6.36-.45 8.74 1.01.26.16.34.5.18.76l-.09.08zm1.11-2.47c-.2.32-.62.42-.94.22-2.39-1.46-6.03-1.88-8.86-1.03-.36.11-.74-.09-.85-.45a.748.748 0 0 1 .45-.85c3.22-.98 7.21-.51 9.96 1.12.31.19.41.62.22.94l-.08.05zm.09-2.58C14.07 9.24 9.06 9.07 6.2 9.96c-.43.13-.89-.11-1.02-.54a.816.816 0 0 1 .54-1.02c3.32-1.01 8.84-.82 12.23 1.27.39.24.51.74.27 1.13-.24.39-.74.51-1.13.27l-.05-.04z"
      />
    </svg>
  );
}

export function IconFileImport({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 2.5L18.5 9H13V4.5zM8 13h3v4h2v-4h3l-3.5-3.5L8 13z"
      />
    </svg>
  );
}

export function IconTrash({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M9 3h6l1 2h4v2H4V5h4l1-2zm1 6h2v9h-2V9zm4 0h2v9h-2V9zM7 9h2v9H7V9zm-1 12h12a1 1 0 0 0 1-1V8H5v12a1 1 0 0 0 1 1z"
      />
    </svg>
  );
}

export function IconMore({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <circle cx="5" cy="12" r="1.75" fill="currentColor" />
      <circle cx="12" cy="12" r="1.75" fill="currentColor" />
      <circle cx="19" cy="12" r="1.75" fill="currentColor" />
    </svg>
  );
}

export function IconCopy({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M8 4h10a2 2 0 0 1 2 2v12h-2V6H8V4zm-2 4h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2zm0 2v10h10V10H6z"
      />
    </svg>
  );
}

export function IconMove({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M4 6a2 2 0 0 1 2-2h5l2 2h5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6zm8.5 3v2.5H9v2h3.5V16l4-3.5L12.5 9z"
      />
    </svg>
  );
}

export function IconUpload({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M11 16V7.85l-2.6 2.6L7 9l5-5 5 5-1.4 1.45-2.6-2.6V16h-2zm-6 4a2 2 0 0 1-2-2v-3h2v3h14v-3h2v3a2 2 0 0 1-2 2H5z"
      />
    </svg>
  );
}

export function IconMediaMusic({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"
      />
    </svg>
  );
}

/** Merch / shopping — bag (distinct from Collection shelves). */
export function IconShoppingBag({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M7.2 7.2V6.1A4.8 4.8 0 0 1 12 1.3a4.8 4.8 0 0 1 4.8 4.8v1.1h2.1A1.6 1.6 0 0 1 20.5 8.8v11A1.6 1.6 0 0 1 18.9 21.4H5.1A1.6 1.6 0 0 1 3.5 19.8v-11A1.6 1.6 0 0 1 5.1 7.2h2.1zm1.7 0h6.2V6.1A3.1 3.1 0 0 0 12 3a3.1 3.1 0 0 0-3.1 3.1v1.1zM5.2 8.9v10.7h13.6V8.9H5.2z"
      />
    </svg>
  );
}

export function IconMediaSeries({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-5.5l1.5 2v1H7v-1l1.5-2H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v8h14V7H5z"
      />
    </svg>
  );
}

/** Scope / subseries picker glyph (stacked layers). */
export function IconSeriesScope({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 3.2 3.5 7.4 12 11.6l8.5-4.2L12 3.2zm0 9.1L3.5 8.1v2.3L12 14.6l8.5-4.2V8.1L12 12.3zm0 3.7L3.5 11.8v2.3L12 18.3l8.5-4.2v-2.3L12 16z"
      />
    </svg>
  );
}

/** MoviesStack — video / play glyph (same mark as IconVideo). */
export function IconMediaMovies({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M21 6.5a1.5 1.5 0 0 0-1.45-1.1C17.9 5 12 5 12 5s-5.9 0-7.55.4A1.5 1.5 0 0 0 3 6.5 26 26 0 0 0 2.5 12 26 26 0 0 0 3 17.5 1.5 1.5 0 0 0 4.45 18.6C6.1 19 12 19 12 19s5.9 0 7.55-.4a1.5 1.5 0 0 0 1.45-1.1A26 26 0 0 0 21.5 12 26 26 0 0 0 21 6.5zM10 15.5v-7l6 3.5-6 3.5z"
      />
    </svg>
  );
}

export function IconMediaBooks({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M6 4h9a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2V6a2 2 0 0 1 2-2zm0 14h10a1 1 0 0 1 1 1H6a1 1 0 0 1-1-1v-1a1 1 0 0 1 1-1zm1-11v8h8V7H7z"
      />
    </svg>
  );
}

export function IconMediaGames({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M7.5 7h9A4.5 4.5 0 0 1 21 11.5v1A4.5 4.5 0 0 1 16.5 17h-9A4.5 4.5 0 0 1 3 12.5v-1A4.5 4.5 0 0 1 7.5 7zM8 10v1.5H6.5v1H8V14h1.5v-1.5H11v-1H9.5V10H8zm7.25.25a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm2.5 2.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"
      />
    </svg>
  );
}

/** Shield badge — default admin profile mark. */
export function IconAdmin({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 4.2c1.38 0 2.5 1.12 2.5 2.5S13.38 10.2 12 10.2 9.5 9.08 9.5 7.7 10.62 5.2 12 5.2zm0 6.3c2.33 0 4.25 1.07 4.25 2.4v1.1H7.75V13.9c0-1.33 1.92-2.4 4.25-2.4z"
      />
    </svg>
  );
}

export function IconStar({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 2.5 14.9 9h6.6l-5.3 4 2 6.5L12 15.8 5.8 19.5l2-6.5L2.5 9h6.6L12 2.5z"
      />
    </svg>
  );
}

export function IconHeadphones({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 3c-4.97 0-9 4.03-9 9v7c0 1.1.9 2 2 2h3v-8H5v-1c0-3.87 3.13-7 7-7s7 3.13 7 7v1h-3v8h3c1.1 0 2-.9 2-2v-7c0-4.97-4.03-9-9-9z"
      />
    </svg>
  );
}

/** Vinyl / disc mark — outer rim + center hole. */
export function IconDisc({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.85"
      />
      <circle
        cx="12"
        cy="12"
        r="2.35"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
}

/** Page / pagination chrome toggle. */
export function IconPage({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        d="M7 3.5h7.2L19 8.3V20.5H7z"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M14 3.5V8.5h5M9.5 12.5h7M9.5 15.5h7M9.5 18.5h4.5"
      />
    </svg>
  );
}

/** Collection shelf — stacked discs; filled check when already in collection. */
export function IconCollection({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <rect
        x="4"
        y="5"
        width="16"
        height="3.2"
        rx="0.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <rect
        x="4"
        y="10.4"
        width="16"
        height="3.2"
        rx="0.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <rect
        x="4"
        y="15.8"
        width="16"
        height="3.2"
        rx="0.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
}

export function IconCollectionAdded({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <rect
        x="3.5"
        y="4.5"
        width="14"
        height="2.8"
        rx="0.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.55"
      />
      <rect
        x="3.5"
        y="9.5"
        width="14"
        height="2.8"
        rx="0.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.55"
      />
      <rect
        x="3.5"
        y="14.5"
        width="10"
        height="2.8"
        rx="0.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.55"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.2 16.2l2.1 2.1 4.2-4.4"
      />
    </svg>
  );
}

export function IconHeart({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 21.35 10.55 20.03C5.4 15.36 2 12.27 2 8.5 2 5.41 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.08C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.41 22 8.5c0 3.77-3.4 6.86-8.55 11.54L12 21.35z"
      />
    </svg>
  );
}

/** Orbit / galaxy glyph for shared universes. */
export function IconUniverse({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <circle
        cx="12"
        cy="12"
        r="2.2"
        fill="currentColor"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="9"
        ry="4.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        transform="rotate(-28 12 12)"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="9"
        ry="4.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        transform="rotate(38 12 12)"
      />
      <circle cx="18.4" cy="9.2" r="1.1" fill="currentColor" />
      <circle cx="6.2" cy="14.6" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function IconZoom({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"
      />
    </svg>
  );
}

/** Reveal panel artwork / hide chrome — frame / expand corners. */
export function IconPanelArt({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M5 5h4.2V3.4H3.4V9.2H5V5zm9.8-1.6V5H19v4.2h1.6V3.4H14.8zM5 14.8H3.4v5.8H9.2V19H5v-4.2zm14 0V19h-4.2v1.6h5.8v-5.8H19z"
      />
    </svg>
  );
}

/** Enter fullscreen now-playing / visualizer mode — soft waveform. */
export function IconVisualizer({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M4.2 9.2h1.8v5.6H4.2V9.2zm3.5-3.4h1.8v12.4H7.7V5.8zm3.5 1.8h1.8v8.8h-1.8V7.6zm3.5-2.6h1.8v14h-1.8v-14zm3.5 4.2h1.8v5.6h-1.8V11.8z"
      />
    </svg>
  );
}

export function IconTabHome({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 3.4 4 9.6V20a1 1 0 0 0 1 1h5.2v-6.2h3.6V21H19a1 1 0 0 0 1-1V9.6L12 3.4z"
      />
    </svg>
  );
}

export function IconTabCatalog({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M5 4h6.2v7.2H5V4zm7.8 0H19v4.8h-6.2V4zM5 12.8h6.2V20H5v-7.2zm7.8 2.4H19V20h-6.2v-4.8z"
      />
    </svg>
  );
}

/** MusicStack ARTISTS tab — people, not the catalog grid. */
export function IconTabArtists({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm6.5 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 13c-3.34 0-7 1.67-7 4.5V20h14v-2.5C16 14.67 12.34 13 9 13zm7.5 0c-.4 0-.8.03-1.18.08A5.4 5.4 0 0 1 17.5 17v3H22v-2.5c0-2.5-2.67-4.5-5.5-4.5z"
      />
    </svg>
  );
}

export function IconTabEvents({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M7 3.5h1.6v1.8h6.8V3.5H17v1.8h1.4A1.6 1.6 0 0 1 20 6.9v12A1.6 1.6 0 0 1 18.4 20.5H5.6A1.6 1.6 0 0 1 4 18.9v-12A1.6 1.6 0 0 1 5.6 5.3H7V3.5zm11.4 6.2H5.6v9.2h12.8v-9.2zM7.4 12.2h3.1v2.4H7.4v-2.4z"
      />
    </svg>
  );
}

export function IconTabPlaylists({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M4.5 6.2h11.2v1.7H4.5V6.2zm0 4.2h11.2v1.7H4.5v-1.7zm0 4.2h7.4v1.7H4.5v-1.7zm12.3-2a2.7 2.7 0 1 0 .9 2V8.6h2.1V6.9h-3.7v5.7z"
      />
    </svg>
  );
}
