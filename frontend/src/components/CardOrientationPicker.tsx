import type { ReactElement } from "react";
import type { CardOrientation } from "../types";
import { useTopBarHoverPicker } from "../useTopBarHoverPicker";
import {
  IconCardBadge,
  IconCardBanner,
  IconCardIcons,
  IconCardLandscape,
  IconCardPortrait,
  IconCardRound,
  IconList,
} from "./MenuIcons";

/** Canonical subject-card order (surfaces omit unsupported ids). */
export const CARD_ORIENTATION_OPTIONS: {
  id: CardOrientation;
  label: string;
  Icon: (props: { className?: string }) => ReactElement;
}[] = [
  { id: "portrait", label: "Portrait", Icon: IconCardPortrait },
  { id: "landscape", label: "Landscape", Icon: IconCardLandscape },
  { id: "banner", label: "Banner", Icon: IconCardBanner },
  { id: "badge", label: "Badge", Icon: IconCardBadge },
  { id: "round", label: "Round", Icon: IconCardRound },
  { id: "icons", label: "Logo", Icon: IconCardIcons },
  { id: "list", label: "List", Icon: IconList },
];

/** Same order for coercion when a stored value isn't supported on a surface. */
const FALLBACK_ORDER: CardOrientation[] = CARD_ORIENTATION_OPTIONS.map(
  (o) => o.id
);

export function resolveCardOrientationAllowed(
  includeBadge: boolean,
  allowed?: readonly CardOrientation[]
): CardOrientation[] {
  const canonical = CARD_ORIENTATION_OPTIONS.map((o) => o.id);
  if (allowed && allowed.length > 0) {
    const want = new Set(allowed);
    // Keep canonical menu order — ignore caller array order.
    return canonical.filter((id) => want.has(id));
  }
  return canonical.filter((id) => includeBadge || id !== "badge");
}

export function getCardOrientationOptions(
  includeBadge = false,
  allowed?: readonly CardOrientation[]
) {
  const allowedIds = resolveCardOrientationAllowed(includeBadge, allowed);
  return {
    allowedIds,
    options: CARD_ORIENTATION_OPTIONS.filter((o) => allowedIds.includes(o.id)),
  };
}

/** Map a stored orientation onto the nearest option this surface supports. */
export function coerceCardOrientation(
  value: CardOrientation,
  allowed: readonly CardOrientation[]
): CardOrientation {
  if (allowed.includes(value)) return value;
  if (value === "badge" && allowed.includes("icons")) return "icons";
  if (value === "round" && allowed.includes("icons")) return "icons";
  if (value === "list" && allowed.includes("portrait")) return "portrait";
  for (const id of FALLBACK_ORDER) {
    if (allowed.includes(id)) return id;
  }
  return allowed[0] ?? "portrait";
}

type Props = {
  value: CardOrientation;
  onChange: (next: CardOrientation) => void;
  className?: string;
  /**
   * When false (default), Badge is hidden.
   * Ignored when `allowed` is set.
   */
  includeBadge?: boolean;
  /** Explicit allow-list for this surface (preferred over includeBadge). */
  allowed?: readonly CardOrientation[];
};

export default function CardOrientationPicker({
  value,
  onChange,
  className = "",
  includeBadge = false,
  allowed,
}: Props) {
  const {
    open,
    setOpen,
    menuPresent,
    menuVisible,
    rootRef,
    onMouseEnter,
    onMouseLeave,
    onToggleClick,
  } = useTopBarHoverPicker();
  const { allowedIds, options } = getCardOrientationOptions(
    includeBadge,
    allowed
  );
  const safeValue = coerceCardOrientation(value, allowedIds);
  const current = options.find((o) => o.id === safeValue) ?? options[0];
  const CurrentIcon = current.Icon;

  return (
    <div
      ref={rootRef}
      className={`card-orientation-picker${open ? " is-open" : ""} ${className}`.trim()}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <button
        type="button"
        className="card-orientation-toggle"
        aria-label={`Cards: ${current.label}. Choose layout.`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Cards: ${current.label}`}
        onClick={onToggleClick}
      >
        <CurrentIcon />
      </button>
      {menuPresent ? (
        <div
          className={`card-orientation-picker__menu ms-menu-pop${
            menuVisible ? " is-open" : ""
          }`}
          role="menu"
          aria-hidden={!menuVisible}
          inert={menuVisible ? undefined : true}
        >
          <div className="card-orientation-picker__menu-panel">
            {options.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="menuitemradio"
                aria-checked={safeValue === id}
                className={safeValue === id ? "active" : ""}
                onClick={() => {
                  onChange(id);
                  setOpen(false);
                }}
              >
                <Icon />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
