"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { withAssetVersion } from "@/lib/asset-version";

export interface OhaengSajuCardProps {
  imageSrc: string;
  imageAlt: string;
  fallbackGradient: string;
  fadeColorClass: string;
  topLeftBadge?: ReactNode;
  topRightBadge?: ReactNode;
  bottomLeftBadge?: ReactNode;
  heightClassName?: string;
  objectPositionClass?: string;
}

export function OhaengSajuCard({
  imageSrc,
  imageAlt,
  fallbackGradient,
  fadeColorClass,
  topLeftBadge,
  topRightBadge,
  bottomLeftBadge,
  heightClassName = "h-[248px] sm:h-[272px]",
  objectPositionClass = "object-[50%_58%]",
}: OhaengSajuCardProps) {
  return (
    <div
      className={`relative w-full overflow-hidden shrink-0 select-none bg-gradient-to-br ${fallbackGradient} ${heightClassName}`}
    >
      {/* 나의 오행 풀블리드 배경 일러스트 */}
      <Image
        src={withAssetVersion(imageSrc)}
        alt={imageAlt}
        fill
        sizes="(max-width: 640px) 300px, 340px"
        quality={80}
        draggable={false}
        className={`object-cover pointer-events-none select-none ${objectPositionClass}`}
      />

      {/* 모바일 길게 누르기 이미지 저장 방지용 투명 보호 레이어 */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] select-none"
      />

      {/* 상단 가장자리 배지 */}
      {(topLeftBadge || topRightBadge) && (
        <div className="absolute inset-x-0 top-0 z-10 px-3 pt-3 flex items-center justify-between gap-2 pointer-events-none">
          {topLeftBadge}
          {topRightBadge}
        </div>
      )}

      {/* 하단 패널 경계 부드러운 페이드 */}
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 bottom-0 z-[2] h-11 bg-gradient-to-t ${fadeColorClass} to-transparent pointer-events-none`}
      />

      {/* 좌측 하단 나의 오행 라벨 (선택) */}
      {bottomLeftBadge && (
        <div className="absolute bottom-2.5 left-3 z-10 pointer-events-none">
          {bottomLeftBadge}
        </div>
      )}
    </div>
  );
}
