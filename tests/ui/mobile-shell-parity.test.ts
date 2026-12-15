import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("PC Mobile-Parity Shell (430px centered mobile frame, desktop preserved for /admin)", () => {
  it("scopes Tailwind sm/md/lg/xl/2xl breakpoints to [data-desktop-layout='true'] and centers .dalto-app-shell at 430px", () => {
    const css = readRepoFile("src/app/globals.css");
    expect(css).toContain("--dalto-mobile-shell-width: 430px;");
    for (const bp of ["sm", "md", "lg", "xl", "2xl"]) {
      expect(css).toContain(`@custom-variant ${bp}`);
    }
    expect(css).toContain('[data-desktop-layout="true"] &');
    expect(css).toContain(
      '.dalto-app-shell:not(:has([data-desktop-layout="true"]))'
    );

    const rootLayout = readRepoFile("src/app/layout.tsx");
    expect(rootLayout).toContain("dalto-app-shell");

    const adminLayout = readRepoFile("src/app/admin/layout.tsx");
    expect(adminLayout).toContain('data-desktop-layout="true"');
  });

  it("aligns fixed top header and bottom navigation bar to the 430px shell and keeps bottom nav visible on PC", () => {
    const pageSrc = readRepoFile("src/app/page.tsx");
    expect(pageSrc).toContain(
      'header className="fixed top-0 left-1/2 -translate-x-1/2 z-40 w-full max-w-[430px]'
    );
    expect(pageSrc).toContain(
      'className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30'
    );
    expect(pageSrc).not.toMatch(
      /aria-label="모바일 하단 메뉴"[\s\S]{0,300}sm:hidden/
    );
  });

  it("keeps all primary user drawers and bottom-sheet modals aligned within the 430px mobile shell", () => {
    const shellModalFiles = [
      "src/components/MyPageDrawer.tsx",
      "src/components/FortuneCatcherModal.tsx",
      "src/components/ArchiveModal.tsx",
      "src/components/ProfileManagerModal.tsx",
      "src/components/SajuChatDrawer.tsx",
      "src/components/SupportCenterModal.tsx",
      "src/components/WalletChargeModal.tsx",
      "src/components/ShareCardStudio.tsx",
    ];

    for (const file of shellModalFiles) {
      const src = readRepoFile(file);
      expect(src, `${file} should constrain container to 430px shell`).toContain(
        "max-w-[430px]"
      );
    }
  });
});
