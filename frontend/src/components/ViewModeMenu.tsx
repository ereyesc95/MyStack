import { useEffect, useState, type ReactElement } from "react";
import {
  requestCloseAppMenu,
  subscribeAppMenuOpen,
} from "../appMenuChrome";
import type { CardOrientation, ReleaseCardLayout } from "../types";
import {
  coerceCardOrientation,
  getCardOrientationOptions,
} from "./CardOrientationPicker";
import {
  COLLECTION_LAYOUT_OPTIONS,
  type CollectionLayout,
} from "./CollectionLayoutPicker";
import { IconCards, IconCheck } from "./MenuIcons";
import {
  coerceReleaseCardLayout,
  getReleaseCardLayoutOptions,
} from "./ReleaseCardLayoutPicker";

export type ViewModeOption<T extends string = string> = {
  id: T;
  label: string;
  Icon?: (props: { className?: string }) => ReactElement;
};

type Props<T extends string> = {
  value: T;
  options: readonly ViewModeOption<T>[];
  onChange: (next: T) => void;
  /** Header button label (default: "View mode"). */
  label?: string;
};

/**
 * Expandable "View mode" picker for AppMenu `menuChrome` on mobile portrait.
 * Lists every available option with a checkmark on the active mode, replacing
 * single-tap cycle buttons without altering desktop/landscape hover pickers.
 */
export default function ViewModeMenu<T extends string>({
  value,
  options,
  onChange,
  label = "View mode",
}: Props<T>) {
  const [open, setOpen] = useState(false);

  useEffect(
    () =>
      subscribeAppMenuOpen((menuOpen) => {
        if (!menuOpen) setOpen(false);
      }),
    []
  );

  if (options.length === 0) return null;

  const current = options.find((o) => o.id === value) ?? options[0]!;
  const HeaderIcon = current.Icon ?? IconCards;

  return (
    <>
      <button
        type="button"
        className="menu-item-with-sub"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        <HeaderIcon className="menu-item-icon" />
        {label}
        <span className="menu-chevron">{open ? "▴" : "▾"}</span>
      </button>
      {open ? (
        <div
          className="app-menu-submenu"
          role="menu"
          aria-label={label}
          onClick={(e) => e.stopPropagation()}
        >
          {options.map((opt) => {
            const isActive = opt.id === current.id;
            const OptIcon = opt.Icon;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                className={isActive ? "active" : ""}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(opt.id);
                  setOpen(false);
                  requestCloseAppMenu();
                }}
              >
                {OptIcon ? (
                  <OptIcon className="menu-item-icon" />
                ) : isActive ? (
                  <IconCheck className="menu-item-icon" />
                ) : null}
                <span
                  className={
                    !OptIcon && !isActive ? "menu-submenu-pad" : undefined
                  }
                >
                  {opt.label}
                </span>
                {OptIcon && isActive ? (
                  <IconCheck className="menu-item-icon view-mode-menu__check" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </>
  );
}

export function CardOrientationMenu({
  value,
  onChange,
  includeBadge = false,
  allowed,
  label = "View mode",
}: {
  value: CardOrientation;
  onChange: (next: CardOrientation) => void;
  includeBadge?: boolean;
  allowed?: readonly CardOrientation[];
  label?: string;
}) {
  const { allowedIds, options } = getCardOrientationOptions(
    includeBadge,
    allowed
  );
  const safeValue = coerceCardOrientation(value, allowedIds);
  return (
    <ViewModeMenu
      value={safeValue}
      options={options}
      onChange={onChange}
      label={label}
    />
  );
}

export function ReleaseCardLayoutMenu({
  value,
  onChange,
  includeList = false,
  allowed,
  label = "View mode",
}: {
  value: ReleaseCardLayout;
  onChange: (next: ReleaseCardLayout) => void;
  includeList?: boolean;
  allowed?: readonly ReleaseCardLayout[];
  label?: string;
}) {
  const { allowedIds, options } = getReleaseCardLayoutOptions(
    includeList,
    allowed
  );
  const safeValue = coerceReleaseCardLayout(value, allowedIds);
  return (
    <ViewModeMenu
      value={safeValue}
      options={options}
      onChange={onChange}
      label={label}
    />
  );
}

export function CollectionLayoutMenu({
  value,
  onChange,
  label = "View mode",
}: {
  value: CollectionLayout;
  onChange: (next: CollectionLayout) => void;
  label?: string;
}) {
  const safeValue: Exclude<CollectionLayout, "shelf"> =
    value === "shelf" ? "list" : value;
  return (
    <ViewModeMenu
      value={safeValue}
      options={COLLECTION_LAYOUT_OPTIONS}
      onChange={onChange}
      label={label}
    />
  );
}
