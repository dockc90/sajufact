"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface HorizontalScrollStripProps {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  ariaLabel?: string;
  showChevrons?: boolean;
  autoCenterActive?: boolean;
  activeKey?: string | number;
}

/**
 * 모바일 터치 스와이프 + 데스크톱 마우스 드래그(6px 임계값) + 휠 가로 스크롤 + 좌우 쉐브론
 * 달토사주 Pastel Moonlight Atelier 톤 공용 가로 스크롤 컨테이너
 */
export function HorizontalScrollStrip({
  children,
  className = "",
  contentClassName = "flex items-center gap-2",
  ariaLabel,
  showChevrons = true,
  autoCenterActive = false,
  activeKey,
}: HorizontalScrollStripProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef({
    isDown: false,
    moved: false,
    startX: 0,
    startScrollLeft: 0,
  });
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const updateScrollEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    updateScrollEdges();
    const el = scrollerRef.current;
    if (!el) return;

    const onScroll = () => updateScrollEdges();
    const onResize = () => updateScrollEdges();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => updateScrollEdges())
        : null;
    observer?.observe(el);

    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      observer?.disconnect();
    };
  }, [updateScrollEdges, children]);

  const hasCenteredRef = useRef(false);
  const centerTrigger = activeKey !== undefined ? activeKey : children;

  useEffect(() => {
    if (!autoCenterActive) return;
    const el = scrollerRef.current;
    if (!el) return;
    const activeChild = el.querySelector<HTMLElement>(
      '[data-active="true"], [aria-pressed="true"], [aria-selected="true"]'
    );
    if (!activeChild) return;
    const elRect = el.getBoundingClientRect();
    const childRect = activeChild.getBoundingClientRect();
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const rawTargetLeft =
      el.scrollLeft +
      (childRect.left - elRect.left) -
      (el.clientWidth - childRect.width) / 2;
    const targetLeft = Math.max(0, Math.min(maxScroll, rawTargetLeft));
    el.scrollTo({
      left: targetLeft,
      behavior: hasCenteredRef.current ? "smooth" : "auto",
    });
    hasCenteredRef.current = true;
  }, [autoCenterActive, centerTrigger]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(160, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  return (
    <div className={`relative group ${className}`}>
      {showChevrons && canLeft && (
        <button
          type="button"
          onClick={() => scrollByStep(-1)}
          aria-label="왼쪽으로 스크롤"
          className="hidden [@media(hover:hover)_and_(pointer:fine)]:flex absolute left-0.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-white/95 hover:bg-violet-50 border border-violet-200/90 text-[#4c3787] shadow-sm items-center justify-center transition"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}

      <div
        ref={scrollerRef}
        role="region"
        aria-label={ariaLabel}
        onMouseDown={(e) => {
          const el = scrollerRef.current;
          if (!el || e.button !== 0) return;
          dragRef.current = {
            isDown: true,
            moved: false,
            startX: e.clientX,
            startScrollLeft: el.scrollLeft,
          };
          setIsDragging(true);
        }}
        onMouseMove={(e) => {
          const el = scrollerRef.current;
          if (!el || !dragRef.current.isDown) return;
          const dx = e.clientX - dragRef.current.startX;
          if (Math.abs(dx) > 6) {
            dragRef.current.moved = true;
          }
          if (dragRef.current.moved) {
            e.preventDefault();
            el.scrollLeft = dragRef.current.startScrollLeft - dx;
          }
        }}
        onMouseUp={() => {
          dragRef.current.isDown = false;
          setIsDragging(false);
        }}
        onMouseLeave={() => {
          dragRef.current.isDown = false;
          setIsDragging(false);
        }}
        onClickCapture={(e) => {
          if (dragRef.current.moved) {
            e.preventDefault();
            e.stopPropagation();
            dragRef.current.moved = false;
          }
        }}
        onWheel={(e) => {
          const el = scrollerRef.current;
          if (!el) return;
          if (
            Math.abs(e.deltaY) > Math.abs(e.deltaX) &&
            el.scrollWidth > el.clientWidth + 4
          ) {
            el.scrollLeft += e.deltaY;
          }
        }}
        className={`overflow-x-auto no-scrollbar select-none ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        <div className={contentClassName}>{children}</div>
      </div>

      {showChevrons && canRight && (
        <button
          type="button"
          onClick={() => scrollByStep(1)}
          aria-label="오른쪽으로 스크롤"
          className="hidden [@media(hover:hover)_and_(pointer:fine)]:flex absolute right-0.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-white/95 hover:bg-violet-50 border border-violet-200/90 text-[#4c3787] shadow-sm items-center justify-center transition"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
