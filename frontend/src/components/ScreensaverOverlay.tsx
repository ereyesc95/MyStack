import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  fetchScreensaverPlaylist,
  type ScreensaverSlide,
} from "../api";
import { globalMusicSetVisualizerOpen } from "../globalMusicPlayer";
import MyStackIcon from "./MyStackIcon";
import MyStackWordmark from "./MyStackWordmark";
import { sampleAccentFromUrl } from "../screensaverAccent";
import { isMobilePortraitLayout, useDeviceLayout } from "../usePhoneLayout";

const ENTER_MS = 400;
const CROSSFADE_MS = 1200;
const DWELL_MS = 15_000;
const MAX_VIDEO_SEC = 10;

type ScopeProps = {
  module: string;
  scope: string;
  bandId?: number | null;
  franchise?: string | null;
};

type Props = {
  open: boolean;
  context: ScopeProps | null;
  onDismiss: () => void;
};

type Slot = {
  slide: ScreensaverSlide;
  key: string;
};

export default function ScreensaverOverlay({
  open,
  context,
  onDismiss,
}: Props) {
  const layout = useDeviceLayout();
  const portrait = isMobilePortraitLayout(layout);
  const rootRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  const [slides, setSlides] = useState<ScreensaverSlide[]>([]);
  const [slots, setSlots] = useState<[Slot | null, Slot | null]>([null, null]);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const slotsRef = useRef(slots);
  const idxRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const swapRaf = useRef<number | null>(null);
  const [accent, setAccent] = useState<string | null>(null);
  const [brandOpaque, setBrandOpaque] = useState(false);
  const brandSlideId = useRef<string | null>(null);

  activeRef.current = active;
  slotsRef.current = slots;

  // Mount / fade
  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setShown(true));
      });
      return () => window.cancelAnimationFrame(id);
    }
    setShown(false);
    setBrandOpaque(false);
    const t = window.setTimeout(() => {
      setMounted(false);
      setSlots([null, null]);
      setSlides([]);
      setAccent(null);
      brandSlideId.current = null;
    }, ENTER_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  // Fetch playlist for context
  useEffect(() => {
    if (!open || !context?.module) return;
    let cancelled = false;
    void fetchScreensaverPlaylist({
      module: context.module,
      scope: context.scope,
      orientation: portrait ? "portrait" : "landscape",
      bandId: context.bandId,
      franchise: context.franchise,
      limit: 12,
    })
      .then((res) => {
        if (cancelled) return;
        const list = (res.slides || []).filter((s) => s?.url);
        if (!list.length) {
          onDismiss();
          return;
        }
        setSlides(list);
        idxRef.current = 0;
        if (list[0]) {
          setSlots([{ slide: list[0], key: `0-${list[0].id}` }, null]);
          setActive(0);
          activeRef.current = 0;
          brandSlideId.current = list[0].id;
          setBrandOpaque(true);
          void sampleAccentFromUrl(list[0].url).then((c) => {
            if (!cancelled && c) setAccent(c);
          });
        }
      })
      .catch(() => {
        if (!cancelled) onDismiss();
      });
    return () => {
      cancelled = true;
    };
  }, [open, context?.module, context?.scope, context?.bandId, context?.franchise, portrait, onDismiss]);

  const showSlide = useCallback((slide: ScreensaverSlide, at: number) => {
    const cur = activeRef.current;
    const curSlot = slotsRef.current[cur];
    if (curSlot && curSlot.slide.url === slide.url) return;
    if (!curSlot) {
      setSlots([{ slide, key: `${at}-${slide.id}` }, null]);
      setActive(0);
      activeRef.current = 0;
      brandSlideId.current = slide.id;
      setBrandOpaque(true);
      void sampleAccentFromUrl(slide.url).then((c) => {
        if (c) setAccent(c);
      });
      return;
    }
    // Brand fades with the media crossfade when the item changes.
    const brandChanged =
      brandSlideId.current !== slide.id ||
      (slotsRef.current[cur]?.slide.logo_url || null) !== (slide.logo_url || null) ||
      (slotsRef.current[cur]?.slide.icon_url || null) !== (slide.icon_url || null) ||
      (slotsRef.current[cur]?.slide.label || "") !== (slide.label || "");
    if (brandChanged) setBrandOpaque(false);

    const inactive = (1 - cur) as 0 | 1;
    setSlots((prev) => {
      const next: [Slot | null, Slot | null] = [prev[0], prev[1]];
      next[inactive] = { slide, key: `${at}-${slide.id}` };
      return next;
    });
    if (swapRaf.current != null) window.cancelAnimationFrame(swapRaf.current);
    swapRaf.current = window.requestAnimationFrame(() => {
      swapRaf.current = window.requestAnimationFrame(() => {
        activeRef.current = inactive;
        setActive(inactive);
        swapRaf.current = null;
        brandSlideId.current = slide.id;
        window.setTimeout(() => setBrandOpaque(true), CROSSFADE_MS * 0.35);
        void sampleAccentFromUrl(slide.url).then((c) => {
          if (c) setAccent(c);
        });
      });
    });
  }, []);

  // Advance slides
  useEffect(() => {
    if (!open || !shown || slides.length === 0) return;
    const clear = () => {
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
    const schedule = (ms: number) => {
      clear();
      timerRef.current = window.setTimeout(() => {
        if (slides.length <= 1) {
          schedule(DWELL_MS);
          return;
        }
        idxRef.current = (idxRef.current + 1) % slides.length;
        const next = slides[idxRef.current]!;
        showSlide(next, idxRef.current);
        schedule(DWELL_MS);
      }, ms);
    };
    schedule(DWELL_MS);
    return clear;
  }, [open, shown, slides, showSlide]);

  // Dismiss on any activity (after enter fade). V → Visualizer.
  useEffect(() => {
    if (!open) return;
    let armed = false;
    const armTimer = window.setTimeout(() => {
      armed = true;
    }, ENTER_MS);
    const dismiss = () => {
      if (!armed) return;
      onDismiss();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!armed) return;
      if (e.key === "v" || e.key === "V") {
        e.preventDefault();
        e.stopPropagation();
        onDismiss();
        globalMusicSetVisualizerOpen(true);
        return;
      }
      onDismiss();
    };
    const opts = { capture: true } as AddEventListenerOptions;
    window.addEventListener("pointerdown", dismiss, opts);
    window.addEventListener("pointermove", dismiss, opts);
    window.addEventListener("keydown", onKey, opts);
    window.addEventListener("wheel", dismiss, opts);
    window.addEventListener("touchstart", dismiss, opts);
    return () => {
      window.clearTimeout(armTimer);
      window.removeEventListener("pointerdown", dismiss, opts);
      window.removeEventListener("pointermove", dismiss, opts);
      window.removeEventListener("keydown", onKey, opts);
      window.removeEventListener("wheel", dismiss, opts);
      window.removeEventListener("touchstart", dismiss, opts);
    };
  }, [open, onDismiss]);

  const activeSlide = slots[active]?.slide ?? null;
  const brandIcon = activeSlide?.icon_url || null;
  const brandLogo = activeSlide?.logo_url || null;
  const brandLabel = activeSlide?.label || activeSlide?.filename || "";
  const hasBrand = Boolean(brandIcon || brandLogo || brandLabel);

  if (!mounted) return null;

  const style = {
    ["--ss-accent" as string]: accent || "var(--accent)",
  } as CSSProperties;

  return createPortal(
    <div
      ref={rootRef}
      className={`mystack-screensaver${shown ? " is-shown" : ""}${
        portrait ? " is-portrait" : " is-landscape"
      }`}
      style={style}
      role="presentation"
      aria-hidden={!shown}
    >
      <div className="mystack-screensaver__bg">
        {([0, 1] as const).map((i) => {
          const slot = slots[i];
          if (!slot) return null;
          const isActive = active === i;
          const { slide } = slot;
          return (
            <div
              key={slot.key}
              className={`mystack-screensaver__layer${
                isActive ? " is-active" : ""
              } mystack-screensaver__layer--${slide.kind}`}
              style={
                slide.kind === "image"
                  ? ({
                      backgroundImage: `url("${slide.url}")`,
                    } as CSSProperties)
                  : undefined
              }
            >
              {slide.kind === "video" ? (
                <video
                  src={slide.url}
                  autoPlay={isActive}
                  muted
                  playsInline
                  loop={false}
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    if (v.duration > MAX_VIDEO_SEC + 0.05) {
                      if (isActive && slides.length > 1) {
                        idxRef.current =
                          (idxRef.current + 1) % slides.length;
                        showSlide(slides[idxRef.current]!, idxRef.current);
                      }
                    }
                  }}
                  onEnded={() => {
                    if (!isActive || slides.length <= 1) return;
                    idxRef.current = (idxRef.current + 1) % slides.length;
                    showSlide(slides[idxRef.current]!, idxRef.current);
                  }}
                />
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="mystack-screensaver__chrome">
        <div className="mystack-screensaver__fade" aria-hidden="true" />
        <div
          className={`mystack-screensaver__item-brand${
            shown && brandOpaque && hasBrand ? " is-visible" : ""
          }`}
        >
          {brandIcon ? (
            <img
              className="mystack-screensaver__item-icon"
              src={brandIcon}
              alt=""
              draggable={false}
            />
          ) : null}
          {brandLogo ? (
            <img
              className="mystack-screensaver__item-logo"
              src={brandLogo}
              alt={brandLabel}
              draggable={false}
            />
          ) : brandLabel ? (
            <span className="mystack-screensaver__item-label">
              {brandLabel}
            </span>
          ) : null}
        </div>
        <div className="mystack-screensaver__mystack">
          <MyStackIcon className="mystack-screensaver__ms-icon" size={36} />
          <MyStackWordmark
            className="mystack-screensaver__ms-word"
            height={22}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
