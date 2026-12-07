<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## DaltoSaju Tone & Manner

All UI additions and restyling MUST follow [docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md) ("Pastel Moonlight Atelier Refined": `.moonlight-atelier-bg`, warm cream-lavender backgrounds `from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3]`, WCAG AA+ brand CTA gradient `from-[#4e3a8f] via-[#6d42c7] to-[#b54872]`, warm plum-mauve ink `#261e3c`/`#4c435e`/`#6a5f7d`, `.glass-card`, `font-serif` titles, unified Five Elements badges from `ELEMENT_BADGE_STYLES`, and `z-[60]` for nested charge/confirm modals above `z-50` drawers).

## Multi-PC Sync Shortcuts (Korean Commands)

When the user sends these short Korean requests in chat, run the corresponding command (use `npm.cmd` on Windows PowerShell, `npm` on macOS/Linux) and NEVER print `.env.local` secret values:

- **"동기화해줘"** / **"최신 코드랑 환경변수 동기화해줘"** → run `npm.cmd run sync` (`git pull --ff-only`, conditional `npm install`, and `vercel env pull .env.local --yes`).
- **"환경변수 올려줘"** → run `npm.cmd run env:push` (uploads changed local `.env.local` keys to Vercel `Development` only, protecting shared Production/Preview keys).
- **"다 올려줘"** / **"환경변수 올리고 커밋 푸시해줘"** → run `npm.cmd run env:push`, then stage, commit, and `git push` (never commit `.env*` files except `.env.example`).
