import MyStackIcon from "./MyStackIcon";

type Props = {
  year: number;
  onClick: () => void;
  /** Top-bar (default), AppMenu row, or icon-only top-bar on very narrow phones. */
  variant?: "bar" | "menu" | "icon";
  className?: string;
};

/** Shared Wrapped entry — same mark + label across modules. */
export default function ModuleWrappedButton({
  year,
  onClick,
  variant = "bar",
  className = "",
}: Props) {
  const label = `${year} Wrapped`;
  const menu = variant === "menu";
  const iconOnly = variant === "icon";
  return (
    <button
      type="button"
      className={[
        "music-home-wrapped-btn",
        menu ? "music-home-wrapped-btn--menu" : "",
        iconOnly ? "music-home-wrapped-btn--icon" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      <MyStackIcon
        className={`music-home-wrapped-btn__mark${
          menu ? " menu-item-icon" : ""
        }`}
        size={menu || iconOnly ? 15 : 13}
      />
      {iconOnly ? null : label}
    </button>
  );
}
