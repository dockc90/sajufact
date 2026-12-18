"use client";

import { useEffect } from "react";

interface SavedScrollStyles {
  scrollY: number;
  htmlOverflow: string;
  htmlOverscrollBehavior: string;
  bodyOverflow: string;
  bodyOverscrollBehavior: string;
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  bodyPaddingRight: string;
}

let activeLockCount = 0;
let savedStyles: SavedScrollStyles | null = null;

function lockBodyScroll() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  activeLockCount += 1;
  if (activeLockCount > 1) return;

  const html = document.documentElement;
  const body = document.body;
  const scrollY = window.scrollY || window.pageYOffset || 0;
  const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);

  savedStyles = {
    scrollY,
    htmlOverflow: html.style.overflow,
    htmlOverscrollBehavior: html.style.overscrollBehavior,
    bodyOverflow: body.style.overflow,
    bodyOverscrollBehavior: body.style.overscrollBehavior,
    bodyPosition: body.style.position,
    bodyTop: body.style.top,
    bodyLeft: body.style.left,
    bodyRight: body.style.right,
    bodyWidth: body.style.width,
    bodyPaddingRight: body.style.paddingRight,
  };

  html.style.overflow = "hidden";
  html.style.overscrollBehavior = "none";

  body.style.overflow = "hidden";
  body.style.overscrollBehavior = "none";
  body.style.position = "fixed";
  body.style.top = `-${scrollY}px`;
  body.style.left = "0";
  body.style.right = "0";
  body.style.width = "100%";

  if (scrollbarWidth > 0) {
    const computedPaddingRight = parseFloat(
      window.getComputedStyle(body).paddingRight || "0"
    );
    body.style.paddingRight = `${computedPaddingRight + scrollbarWidth}px`;
  }
}

function unlockBodyScroll() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (activeLockCount === 0) return;

  activeLockCount -= 1;
  if (activeLockCount > 0 || !savedStyles) return;

  const html = document.documentElement;
  const body = document.body;
  const prev = savedStyles;
  savedStyles = null;

  const prevScrollBehavior = html.style.scrollBehavior;

  html.style.overflow = prev.htmlOverflow;
  html.style.overscrollBehavior = prev.htmlOverscrollBehavior;

  body.style.overflow = prev.bodyOverflow;
  body.style.overscrollBehavior = prev.bodyOverscrollBehavior;
  body.style.position = prev.bodyPosition;
  body.style.top = prev.bodyTop;
  body.style.left = prev.bodyLeft;
  body.style.right = prev.bodyRight;
  body.style.width = prev.bodyWidth;
  body.style.paddingRight = prev.bodyPaddingRight;

  // Restore scroll position instantly even if smooth scroll is enabled globally
  html.style.scrollBehavior = "auto";
  window.scrollTo(0, prev.scrollY);
  html.style.scrollBehavior = prevScrollBehavior;
}

/**
 * 모달·드로어·바텀시트가 열려 있는 동안 뒤 배경(body/html)의 스크롤을 잠급니다.
 * - 중첩 모달을 카운터로 안전하게 처리합니다.
 * - iOS Safari / 인앱 브라우저에서도 배경이 밀리지 않도록 position: fixed + scrollY 복원을 사용합니다.
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    lockBodyScroll();
    return () => {
      unlockBodyScroll();
    };
  }, [locked]);
}
