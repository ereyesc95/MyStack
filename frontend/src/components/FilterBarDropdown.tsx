import {
  useEffect,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from "react";

const EXIT_MS = 180;

type Props = {
  open: boolean;
  children: ReactNode;
  className?: string;
  /** Panel chrome class. Default Records-style filter dropdown. Pass "" for custom menus. */
  baseClass?: string;
  /** Default listbox panel (`ul`). Use `div` for searchable panels. */
  as?: "ul" | "div";
} & Omit<HTMLAttributes<HTMLElement>, "className" | "children">;

/**
 * Filter-subbar dropdown with slide down/up (enter + delayed exit).
 * Pair with `.collection-browse__dropdown` / `.filter-bar-dropdown` styles.
 */
export default function FilterBarDropdown({
  open,
  children,
  className = "",
  baseClass = "collection-browse__dropdown",
  as = "ul",
  role,
  ...rest
}: Props) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setShown(true));
      });
      return () => window.cancelAnimationFrame(id);
    }
    if (!mounted) return;
    setShown(false);
    const t = window.setTimeout(() => setMounted(false), EXIT_MS);
    return () => window.clearTimeout(t);
  }, [open, mounted]);

  if (!mounted) return null;

  const cls = [
    baseClass.trim(),
    "filter-bar-dropdown",
    className.trim(),
    shown ? "is-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (as === "div") {
    return (
      <div className={cls} role={role} {...rest}>
        {children}
      </div>
    );
  }

  return (
    <ul className={cls} role={role ?? "listbox"} {...rest}>
      {children}
    </ul>
  );
}
