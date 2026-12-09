import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderResultClient } from "@/components/OrderResultClient";
import { safeDecodeURIComponent } from "@/lib/utils";

export const metadata: Metadata = {
  title: "사주 결과지",
  robots: { index: false, follow: false },
};

async function ResultOrderContent({
  params,
}: {
  params: Promise<{ orderCode: string }>;
}) {
  const { orderCode } = await params;
  return <OrderResultClient orderCode={safeDecodeURIComponent(orderCode)} />;
}

export default function ResultOrderPage({
  params,
}: {
  params: Promise<{ orderCode: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] flex items-center justify-center p-4">
          <div className="glass-card rounded-[32px] p-8 max-w-sm w-full text-center space-y-2">
            <p className="text-2xl">🌕</p>
            <p className="font-serif text-base font-black text-[#261e3c]">
              결과지를 준비하고 있어요...
            </p>
          </div>
        </div>
      }
    >
      <ResultOrderContent params={params} />
    </Suspense>
  );
}
