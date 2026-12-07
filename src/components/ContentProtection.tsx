"use client";

import { useEffect } from "react";

const TEXT_INPUT_TYPES = new Set([
  "",
  "text",
  "search",
  "tel",
  "url",
  "email",
  "password",
  "number",
]);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) {
    return TEXT_INPUT_TYPES.has((target.type || "text").toLowerCase());
  }
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

function shouldAllowNativeInteraction(target: EventTarget | null): boolean {
  if (
    typeof window !== "undefined" &&
    window.location.pathname.startsWith("/admin")
  ) {
    return true;
  }
  if (target instanceof Element) {
    if (target.closest('[data-allow-save="true"]')) {
      return true;
    }
  }
  if (isEditableTarget(target)) {
    return true;
  }
  return false;
}

/**
 * 전역 콘텐츠 보호 (모바일 이미지 길게 누르기 저장 방지 + PC 우클릭/드래그 차단)
 * - 일반 페이지의 우클릭(contextmenu)과 이미지·요소 드래그(dragstart)를 차단합니다.
 * - 입력창(input/textarea) 붙여넣기, iOS 저장 전용 모달([data-allow-save="true"]),
 *   관리자 페이지(/admin)는 정상 동작하도록 예외 처리합니다.
 */
export function ContentProtection() {
  useEffect(() => {
    const handleContextMenu = (event: MouseEvent) => {
      if (shouldAllowNativeInteraction(event.target)) return;
      event.preventDefault();
    };

    const handleDragStart = (event: DragEvent) => {
      if (shouldAllowNativeInteraction(event.target)) return;
      event.preventDefault();
    };

    document.addEventListener("contextmenu", handleContextMenu, {
      capture: true,
    });
    document.addEventListener("dragstart", handleDragStart, {
      capture: true,
    });

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu, {
        capture: true,
      });
      document.removeEventListener("dragstart", handleDragStart, {
        capture: true,
      });
    };
  }, []);

  return null;
}
