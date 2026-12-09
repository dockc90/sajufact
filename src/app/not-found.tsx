import Link from "next/link";
import { Home, Sparkles } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] text-[#261e3c] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-[32px] glass-card border border-white/90 p-7 sm:p-8 shadow-[0_24px_60px_rgba(42,29,79,0.16)] text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-3xl moonlight-atelier-bg flex items-center justify-center shadow-md border border-violet-300/25">
          <span className="text-3xl" aria-hidden="true">
            🐇
          </span>
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-[#4e3a8f] px-3 py-1 text-[11px] font-extrabold">
            <Sparkles className="w-3 h-3" />
            404 · 페이지를 찾을 수 없어요
          </span>
          <h1 className="font-serif text-xl sm:text-2xl font-black text-[#261e3c] leading-snug break-keep">
            달빛 너머로 사라진 주소예요
          </h1>
          <p className="text-sm text-[#4c435e] leading-relaxed break-keep">
            입력하신 주소가 잘못되었거나 만료된 링크일 수 있어요. 홈으로 돌아가
            오늘의 무료 운세와 내 사주 카드를 확인해 보세요.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <Link
            href="/"
            className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-sm font-black shadow-md transition inline-flex items-center justify-center gap-2"
          >
            <Home className="w-4 h-4" />
            달토사주 홈으로 돌아가기
          </Link>
          <Link
            href="/?support=1"
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-[#6a5f7d] hover:text-[#4e3a8f] transition"
          >
            결제·결과지 열람에 문제가 있나요? 고객센터 문의 →
          </Link>
        </div>
      </div>
    </div>
  );
}
