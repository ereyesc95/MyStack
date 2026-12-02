import type { ReactElement } from "react";
import type { ReleaseCardLayout } from "../types";
import { useTopBarHoverPicker } from "../useTopBarHoverPicker";
import { IconCardBanner, IconCardCover, IconList } from "./MenuIcons";

export const RELEASE_CARD_LAYOUT_OPTIONS: {
  id: ReleaseCardLayout;
  label: string;
  Icon: (props: { className?: string }) => ReactElement;
}[] = [
  { id: "cover", label: "Cover", Icon: IconCardCover },
  { id: "banner", label: "Banner", Icon: IconCardBanner },
  { id: "list", label: "List", Icon: IconList },
];

export function resolveReleaseCardLayoutAllowed(
  includeList: boolean,
  allowed?: readonly ReleaseCardLayout[]
): ReleaseCardLayout[] {
  const canonical = RELEASE_CARD_LAYOUT_OPTIONS.map((o) => o.id);
  if (allowed && allowed.length > 0) {
    const want = new Set(allowed);
    // Keep Cover → Banner → List order — ignore caller array order.
    return canonical.filter((id) => want.has(id));
  }
  return canonical.filter((id) => includeList || id !== "list");
}

export function getReleaseCardLayoutOptions(
  includeList = false,
  allowed?: readonly ReleaseCardLayout[]
) {
  const allowedIds = resolveReleaseCardLayoutAllowed(includeList, allowed);
  return {
    allowedIds,
    options: RELEASE_CARD_LAYOUT_OPTIONS.filter((o) =>
      allowedIds.includes(o.id)
    ),
  };
}

/** Map a stored release layout onto what this surface supports. */
export function coerceReleaseCardLayout(
  value: ReleaseCardLayout,
  allowed: readonly ReleaseCardLayout[]
): ReleaseCardLayout {
  if (allowed.includes(value)) return value;
  if (value === "list" && allowed.includes("cover")) return "cover";
  if (allowed.includes("cover")) return "cover";
  if (allowed.includes("banner")) return "banner";
  return allowed[0] ?? "cover";
}

type Props = {
  value: ReleaseCardLayout;
  onChange: (next: ReleaseCardLayout) => void;
  className?: string;
  /** Catalog albums/singles: include text List. Artist pages stay Cover/Banner. */
  includeList?: boolean;
  /** Explicit allow-list (preferred over includeList when set). */
  allowed?: readonly ReleaseCardLayout[];
};

export default function ReleaseCardLayoutPicker({
  value,
  onChange,
  className = "",
  includeList = false,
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
  const { allowedIds, options } = getReleaseCardLayoutOptions(
    includeList,
    allowed
  );
  const safeValue = coerceReleaseCardLayout(value, allowedIds);
  const current = options.find((o) => o.id === safeValue) ?? options[0];
  const CurrentIcon = current.Icon;

  return (
    <div
      ref={rootRef}
      className={`card-orientation-picker release-card-layout-picker${
        open ? " is-open" : ""
      } ${className}`.trim()}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <button
        type="button"
        className="card-orientation-toggle"
        aria-label={`Release cards: ${current.label}. Choose layout.`}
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
