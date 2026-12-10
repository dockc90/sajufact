export interface AdminHeaderScrollInput {
  /** Current vertical scroll offset in px (`window.scrollY`). */
  scrollY: number;
  /** Bottom edge of the full in-flow header relative to the viewport (`rect.bottom`). */
  headerBottom: number;
  /** Whether the compact floating bar is currently active. */
  isCurrentlyMinimized: boolean;
}

/** Enter minimized mode once the full header has essentially exited the viewport. */
export const ADMIN_HEADER_MINIMIZE_ENTER_BOTTOM_PX = 8;
/** Hysteresis exit band to prevent jitter when scroll hovers around the header boundary. */
export const ADMIN_HEADER_MINIMIZE_EXIT_BOTTOM_PX = 36;
/** Minimum vertical scroll before minimized bar can activate. */
export const ADMIN_HEADER_MINIMIZE_MIN_SCROLL_Y_PX = 24;
/** Near-top scroll reset threshold where full header always wins. */
export const ADMIN_HEADER_MINIMIZE_TOP_RESET_SCROLL_Y_PX = 8;

export function computeAdminHeaderMinimized({
  scrollY,
  headerBottom,
  isCurrentlyMinimized,
}: AdminHeaderScrollInput): boolean {
  if (!Number.isFinite(scrollY) || !Number.isFinite(headerBottom)) {
    return false;
  }

  if (scrollY <= ADMIN_HEADER_MINIMIZE_TOP_RESET_SCROLL_Y_PX) {
    return false;
  }

  if (isCurrentlyMinimized) {
    return headerBottom <= ADMIN_HEADER_MINIMIZE_EXIT_BOTTOM_PX;
  }

  return (
    scrollY >= ADMIN_HEADER_MINIMIZE_MIN_SCROLL_Y_PX &&
    headerBottom <= ADMIN_HEADER_MINIMIZE_ENTER_BOTTOM_PX
  );
}

export function computeCenteredTabScrollLeft(params: {
  tabOffsetLeft: number;
  tabWidth: number;
  containerWidth: number;
  containerScrollWidth: number;
}): number {
  const { tabOffsetLeft, tabWidth, containerWidth, containerScrollWidth } = params;
  if (
    !Number.isFinite(tabOffsetLeft) ||
    !Number.isFinite(tabWidth) ||
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(containerScrollWidth) ||
    containerWidth <= 0 ||
    containerScrollWidth <= containerWidth
  ) {
    return 0;
  }

  const ideal = tabOffsetLeft - containerWidth / 2 + tabWidth / 2;
  const maxScroll = Math.max(0, containerScrollWidth - containerWidth);
  return Math.max(0, Math.min(maxScroll, Math.round(ideal)));
}
