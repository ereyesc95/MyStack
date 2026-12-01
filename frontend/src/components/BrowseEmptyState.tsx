import type { ReactNode } from "react";

type Props = {
  /** Primary line — keep short; default suits catalog grids. */
  message?: string;
  children?: ReactNode;
  className?: string;
};

/** Lightweight empty slot for catalog / related browse scrolls. */
export default function BrowseEmptyState({
  message = "No media found",
  children,
  className = "",
}: Props) {
  return (
    <div
      className={`artist-browse-empty${className ? ` ${className}` : ""}`}
      role="status"
    >
      {children ?? <p className="muted">{message}</p>}
    </div>
  );
}
