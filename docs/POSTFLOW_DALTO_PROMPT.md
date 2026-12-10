# 달토사주 (DaltoSaju) 전용 Project Postflow 고도화 프롬프트

> 아래 프롬프트를 그대로 복사해 **Project Postflow** 작업창에 붙여넣으면, `오늘밤 사주` 파이프라인과 충돌 없이 `달토사주 (https://daltosaju.com)` 전용 오가닉 SNS 자동화 파이프라인을 바로 구축할 수 있습니다.

---

```markdown
[목표]
Meta 유료 광고 없이 매일 오가닉 SNS 업로드만으로 `달토사주`(https://daltosaju.com)의 무료 체험 유입(오늘 조선 신분 뽑기·무료 자연물상 카드·밤 11시 무료 수다권)과 990원~29,700원 당근 충전 결제를 끌어올릴 수 있도록, Project Postflow의 `달토사주` 전용 브랜드 파이프라인(기획·생성·유료화면 캡처·검수·예약발행·UTM 성과 추적)을 구축·고도화해줘.

먼저 현재 Postflow 코드베이스의 구조(지원 플랫폼, 기존 브랜드 프리셋/프롬프트 구조, 브라우저 캡처/이미지·영상 렌더러, 예약 큐/발행 API, DB 스키마)를 분석해서 **재사용할 공통 기능 vs `달토사주` 전용으로 새로 추가할 모듈**을 표로 정리해 보여준 뒤 구현해줘.

---

### 1. 브랜드 · 퍼널 · 에셋 컨텍스트 (`달토사주` / `DaltoSaju`)
- **서비스명 / 도메인:** 달토사주 / `https://daltosaju.com`
- **핵심 페르소나 (자매 브랜드 `오늘밤 사주`의 반말 로판 도령과 100% 차별화):**
  - **메인 마스코트:** **달토끼 (`🐇 달토`)** — 딱딱한 한자·명리 용어 대신 **자연 물상 비유(큰 소나무·촛불·보석·봄비 등) + 현실 처방전**으로 다정하고 직관적으로 말하는 친근한 존댓말 톤 (`🐇` `🌕` `🥕` `✨`).
  - **4인 4색 AI 상담사 페르소나 (비교·투표 콘텐츠 핵심 소재):**
    1. `fact` — **뼈때리는 팩트 달토**: 빈말 없이 사주 핵심만 짚고, 끝에 다정한 현실 처방 1줄을 붙이는 애정 어린 팩폭 스타일.
    2. `master` — **35년 경력 달도사**: `~하오 / ~합니다` 품격 있는 정통 명리 어조로 대운·세운과 그릇을 짚어주는 대가.
    3. `warm` — **달빛 공감 힐러 달토**: 지친 마음을 먼저 안아주고 부족한 오행을 채우는 부드러운 힐링 루틴을 건네는 공감형.
    4. `strategist` — **연애·재물 전략가 달토**: ① 핵심 판세 ② Do ③ Don't로 타이밍과 행동 전략을 깔끔하게 짜주는 코치.
  - **시그니처 예시:**
    - "사주 앱 2~3만 원 내기 아까워서 만든 990원 정밀 사주, 근데 퀄리티가 좀 과해요 🐇🥕"
    - "오늘 출근길 내 조선 신분 뽑았는데 '20위 노비: 납작 엎드려 에너지 아끼는 날' 떴어요ㅋㅋ 오늘 다들 뭐 떴어요?"
    - "같은 고민인데 팩트 달토 vs 힐러 달토 답변 온도차 실화인가요? 오늘 밤 11시 무료 수다권 3회 리셋되면 바로 물어보세요 🌕"
- **비주얼 톤 (`Pastel Moonlight Atelier Refined`):**
  - 베이스 캔버스: 웜 크림-라벤더 (`#FDF7F2` → `#F8F1FB` → `#FFF9F3`)
  - 문라이트 스포트라이트: 딥 인디고 (`#1B1334` → `#291C4D` → `#3A2560`) + 달빛 골드 (`#F7D78C`)
  - 브랜드 CTA 그라데이션: `#4E3A8F` → `#6D42C7` → `#B54872`
  - 당근 포인트: `#C2410C` / 웜 피치 `#FFF4E8`
  - 웜 플럼-모브 잉크: `#261E3C` / `#4C435E` / `#6A5F7D`
  - 오행 통일 배지: 목(`#15803D`/`#DCFCE7`), 화(`#BE123C`/`#FFE4E6`), 토(`#A16207`/`#FEF3C7`), 금(`#475569`/`#EEF2F7`), 수(`#1D4ED8`/`#E0EAFF`)
- **전환 퍼널 원칙 (달토사주 특화 투트랙):**
  - **트랙 A (0원 진입 바이럴 훅):** 로그인 없이 10초 만에 **① 오늘 내 조선 신분(임금 1위~노비 20위) 행운카드 `#1` 무료 저장**, **② 내 10천간 자연물상 사주카드 `#1`(9:16·4:5) 무료 저장**, **③ 매일 밤 11시(자시) 무료 1:1 수다권 1장(3회) 자동 충전**, **④ 모든 정밀 사주 앞부분 30% 무료 미리보기**로 랜딩시킬 것.
  - **트랙 B (990원 초저가 가성비 충격 훅):** 고단가 서비스와 달리 달토사주는 **990원(당근 1개)** 자체가 강력한 클릭 훅이므로 언박싱/비교 포맷에서 적극 활용하되, 아래 정확한 가격 체계를 준수할 것(과장 금지):
    - **당근 1개 (990원) 메뉴 7종:** 990원 사주(`lifetime`), 2027 정미년 신년운세(`newyear2027`), 연애·도화살(`love`), 너와 나의 오행 궁합(`compatibility`), 2026~2028 3년 흐름(`yeonun`), 계약·이직·고백 길일(`taekil`), 시험·합격운(`exam`) — 또는 1:1 수다 9회 교환 / 스페셜·히든 카드 `#2~#12` 중복 없는 리롤.
    - **당근 2개 (1,980원) 메뉴 1종:** 인생 10년 대운(`daeun`) — *"모든 사주 990원"* 같은 부정확 표현 금지, **"990원부터 / 정밀 사주 1당근(990원), 인생 10년 대운 2당근(1,980원)"**으로 정확 표기.
    - **당근 충전 패키지 5종:** 맛보기 1당근 990원 / 초보 3당근 2,970원(BEST) / 단골 5당근 4,950원 / 애착 10+1=11당근 9,900원 / 마스터 30+4=34당근 29,700원.
- **실제 랜딩 딥링크 (`https://daltosaju.com` 기준 — 쿼리 파라미터 진입 자동 지원):**
  - 오늘 일진 & 조선 20계급 신분 행운카드 `#1` 무료: `https://daltosaju.com/?start=today`
  - 영험한 달(FortuneCatcher) 뽑기 직행: `https://daltosaju.com/?start=catcher`
  - 990원 사주 & 10천간 자연물상 무료 카드 `#1`: `https://daltosaju.com/?start=lifetime`
  - 2027 정미년 신년운세 (파동 그래프 + `.ics` 캘린더): `https://daltosaju.com/?start=newyear2027`
  - 너와 나의 오행 궁합 (상대방 입력창 바로 열기): `https://daltosaju.com/?start=compat`
  - 연애·도화살 & 배우자궁 운명의 상대 8유형 몽타주: `https://daltosaju.com/?start=love`
  - 4인 4색 달토 1:1 상담실 (밤 11시 무료 수다권 3회): `https://daltosaju.com/?start=chat` (페르소나 직행 시 `&persona=fact|master|warm|strategist`)
  - 계약·이직·고백 길일(택일): `https://daltosaju.com/?start=taekil`
  - 시험·합격운: `https://daltosaju.com/?start=exam`
  - 인생 10년 대운: `https://daltosaju.com/?start=daeun`
- **호스팅된 정적 비주얼 에셋 (`https://daltosaju.com` 기준, 총 370+종):**
  - **조선 20계급 행운카드 240종** (20계급 × 12변형: 기본 `#1` 무료, 스페셜 `#2~#8`, 히든 `#9~#12` [초승달 그네·은하수 오로라·진주 위시코어·만월 마스터피스]):
    - `/images/ranks/{rank-01-king,rank-02-prince,rank-03-prime,rank-04-general,rank-05-inspector,rank-06-magistrate,rank-07-top-scholar,rank-08-noble,rank-09-merchant,rank-10-doctor,rank-11-artist,rank-12-scholar,rank-13-musician,rank-14-innkeeper,rank-15-peddler,rank-16-farmer,rank-17-blacksmith,rank-18-clown,rank-19-butcher,rank-20-servant}.webp` (`#2~#12`는 `-{2..12}.webp` 접미사)
  - **10천간 자연물상 사주카드 120종** (10천간 × 12변형: 기본 `#1` 무료, 스페셜 `#2~#8`, 히든 `#9~#12`):
    - `/images/bg/{wood-tree,wood-flower,fire-sun,fire-candle,earth-mountain,earth-field,metal-rock,metal-gem,water-ocean,water-rain}.webp` (`#2~#12`는 `-{2..12}.webp` 접미사)
  - **마스코트 & 숏폼 루프 영상 12종:**
    - `/mascot/dalto-{basic,compat,daeun,exam,love,mortar,newyear2027,rabbit,taekil,yeonun}-v3.webp`, `/mascot/mystic-moon-v3.webp`
    - **`/mascot/dalto-mortar-loop-v3.mp4`** (절구 찧는 달토끼 루프 MP4 — 릴스·쇼츠 인트로/전환 컷으로 활용!)

---

### 2. 핵심 구현 요구사항

#### (1) 요일별 7대 콘텐츠 필라(Content Pillar) 로테이션 & 14일 중복 쿨다운
매일 같은 포맷을 반복하면 도달이 급락하므로 아래 7대 필라를 요일별로 로테이션하고, 최근 14일간 사용한 계급(`rank-01`~`20`), 자연물상(`wood-tree`~`water-rain`), 카드 변형 번호(`#1~#12`), 핵심 훅 문구 중복을 방지해줘.
- **월 (`mon_990_unboxing`):** 월요병 & 2027 돈·이직 **990원 가성비 언박싱** (12개월 파동 그래프 + `.ics` 캘린더 캡처) → `/?start=newyear2027`
- **화 (`tue_10stems_card`):** **10천간 자연물상** 10유형 순환 연재 + **9:16 무료 개운 잠금화면** 자랑 (저장·공유 유도) → `/?start=lifetime`
- **수 (`wed_joseon_rank`):** 발행 당일 **실제 KST 일진(천간/지지)** 정확 계산 반영(할루시네이션 금지) + **"오늘 내 조선 신분은? 임금 vs 노비"** 20계급 댓글 참여 밈 → `/?start=today` (또는 `/?start=catcher`)
- **목 (`thu_4persona_vs`):** **4인 4색 달토 상담실 비교**("같은 고민인데 팩트 달토 vs 힐러 달토 답변 온도차") + **매일 밤 11시 무료 수다권 3회** 훅 → `/?start=chat&persona=fact`
- **금 (`fri_compat_destiny`):** 불금 **너와 나의 오행 궁합** & 배우자궁 **운명의 상대 8유형 몽타주 카드** (친구·썸남 태그 & 초대 링크 유도) → `/?start=compat` 또는 `/?start=love`
- **토 (`sat_hidden_collection`):** **360종 달토 카드 히든(`#9~#12`)** 도감 비주얼 쇼케이스 + 시험·합격운/길일(택일) 틈새 수요 → `/?start=exam` 또는 `/?start=taekil`
- **일 (`sun_23kst_healer`):** 일요일 밤 **23:00(자시) 리셋 카운트다운** — 힐러 달토의 위로 밤편지 & 무료 수다권·내일 신분 오픈 예고 → `/?start=today` (또는 `/?start=chat&persona=warm`)

#### (2) 유료 결과 화면 캡처·녹화용 마케팅 무료 계정 연동 (`test-login` & `paid-report`)
`달토사주`에는 매출 통계에서 자동 제외(`pay_method: "ad_free"` / 0원)되는 마케팅 전용 무료 계정이 이미 구현되어 있어. 370+종 정적 에셋과 함께 실제 유료 UX 화면을 릴스·캐러셀·쇼츠 소재로 활용할 수 있도록 연동해줘.
- **인증 스펙 (비밀번호 평문 코드·로그·커밋 절대 금지):**
  - Postflow `.env` 환경변수 `DALTO_AD_LOGIN_ID`, `DALTO_AD_LOGIN_PASSWORD`에서만 읽을 것 (미설정 시 공개 에셋 370+종 모드로 안전 폴백).
  - API 로그인: `POST https://daltosaju.com/api/auth/test-login` (`{ "id": "...", "password": "..." }`) → HttpOnly 세션 쿠키(`dalto_ad_session`, `sajufact_phone_session(isAdAccount: true)`) 발급 및 당근 999+ 부여 (5회 연속 실패 시 10분 IP 잠금이 있으므로 세션 쿠키 재사용 필수).
  - 브라우저 UI 로그인 필요 시: `https://daltosaju.com/?start=mypage&ad_login=1` 진입 시 마이페이지 내 마케팅/테스트 로그인 입력창이 열림.
  - JSON 유료 리포트 API(보조): `POST https://daltosaju.com/api/marketing/paid-report` (세션 쿠키 또는 `X-Ad-Id`, `X-Ad-Password` 헤더 지원).
- **소재화할 유료 킬러 화면 6종:**
  1. **영험한 달(`FortuneCatcher`) 뽑기 → 조선 20계급 신분 행운카드 공개 연출**
  2. **9:16 / 4:5 달토 사주카드(`ShareCardStudio`) & 히든(`#9~#12`) 리롤 연출**
  3. **`2027 12개월 운세 파동 곡선`(`MonthlyWaveChart`) & 애플/구글 캘린더(`.ics`) 원터치 등록**
  4. **`배우자궁 운명의 상대 몽타주 카드` 8유형(`DestinyMatchCard`) 9:16 PNG 저장 화면**
  5. **`9:16 감성 개운 잠금화면`(`LuckyWallpaperCard`) 아이폰 시계 ON/OFF 토글 연출**
  6. **`4인 4색 달토 1:1 상담실`(`SajuChatDrawer`) & `1초 질문 컷`(`InteractiveReflectionCut`)**
- **AI 생성 비용 & 개인정보 방어 (필수):**
  - `/api/marketing/paid-report`나 새 유료 리포트를 매번 호출하면 Gemini 생성 비용이 누적되므로, **기본적으로 보관함에 미리 생성해둔 샘플 결과지(`/result/{orderCode}`)를 열어서 재사용 캡처/녹화**할 것 (신규 샘플 생성은 명시적 수동 트리거 + 주간 상한 제한).
  - 캡처/녹화 결과물에 테스트 전화번호, 주문번호, 로그인 폼, `?ad_login=1` 주소창이 노출되지 않도록 크롭/마스킹할 것.
  - 환경변수 값 및 세션 쿠키는 절대 콘솔 로그, 에러 리포트, Git에 남기지 말 것.

#### (3) 채널별 네이티브 변환 (동일 복붙 발행 금지)
- **Threads(스레드):** 친근한 존댓말 + 귀여운 팩트 폭격(`🐇🥕`), 첫 줄 25~45자 훅, 짧은 줄바꿈. **도달 저하 방어를 위해 메인 본문에는 외부 링크를 넣지 않고, 첫 번째 답글(First Reply)에 UTM 링크와 CTA를 분리 발행**(API 제약 시 원클릭 복사/대기 큐 제공). 수요일 조선 신분 댓글 놀이, 목요일 4페르소나 투표 적극 활용.
- **Instagram (캐러셀 / 릴스 / 스토리):** 파스텔 문라이트 아틀리에(크림·라벤더·골드) 톤으로 `4:5` 캐러셀(4~6장: 훅 → 10천간 물상/조선 신분/유료 화면 티저 → 990원·무료 CTA) 또는 `9:16` 릴스/스토리(`dalto-mortar-loop-v3.mp4` 절구 루프 + 실제 화면 녹화 결합).
- **YouTube Shorts (자동발행 · 7일 예약 & 요일 필라별 첫 댓글 자동 등록):**
  - 0~2초 강렬한 훅 자막("990원 사주 퀄리티 실화?", "오늘 내 조선 신분 노비 뜸ㅋㅋ") + `dalto-mortar-loop-v3.mp4` 절구 인트로/실제 UI 녹화.
  - **깔끔한 URL 노출 원칙:** 유튜브 채널 프로필·쇼츠 설명란·첫 댓글에는 `.com/?start=...&utm_...` 같은 긴 쿼리를 노출하지 않고, 깔끔하게 **`daltosaju.com`** (`프로필 상단 링크 (daltosaju.com)`)만 표기할 것 (`daltosaju.com`의 `UtmTracker`가 `youtube.com` 리퍼러를 `auto_referral`로 자동 집계함).
  - **요일 필라별 첫 댓글 자동 세팅 (`youtubeFirstComment`):** 7일 배치 생성·예약 큐 생성 시 각 게시물의 요일(`pillar_id`)에 맞는 첫 댓글 초안을 `marketing/youtube/postflow-youtube-pillar-comments.json` 프리셋 기준으로 자동 매칭·편집 가능하게 저장하고, 쇼츠 업로드 완료(`videoId` 확보) 직후 YouTube Data API v3 `commentThreads.insert` (`youtube.force-ssl` 스코프)로 **첫 댓글을 자동 작성**(중복 작성 방지 `youtube_comment_id` idempotency 저장 + 실패 시 재시도)할 것.
  - **고정(Pin) 보조 UX:** YouTube 공식 API는 댓글 `고정(Pin)`을 미지원하므로, 자동 댓글 작성 완료 후 검수/발행 완료 카드에 **`YouTube Studio 댓글 바로가기(고정 1탭)` 링크 + 댓글 원클릭 복사 + `고정 완료` 체크박스**를 제공할 것.
- **TikTok / 네이버 블로그·카페 요약본(선택):** 쇼츠 원고를 플랫폼 톤에 맞게 경량 변환해 재활용.

#### (4) 반자동 ‘주간 배치 생성 + 빠른 검수’ & 투트랙 황금시간대 지터 예약
- **1단계:** 원클릭으로 **7일치 배치 초안 생성** (요일 필라·실제 날짜별 KST 일진·에셋 370+종/유료 캡처 자동 매칭).
- **2단계:** 검수 큐에서 첫 줄 훅·본문·첫 댓글 링크·이미지를 빠르게 수정/승인(`draft` → `approved` → `scheduled`).
- **3단계:** 자매 브랜드(`오늘밤 사주` 21:00~23:30)와 겹치지 않도록 달토사주 전용 투트랙 타임에 예약하되, 정각 봇 패턴 회피를 위해 **±7~18분 랜덤 지터** 자동 적용:
  - **출근길 슬롯 (08:00~09:00 KST):** 월·수·토 권장 (오늘 조선 신분 뽑기, 월요병 990원 언박싱, 주말 도감)
  - **자시 리셋 슬롯 (22:15~23:05 KST):** 화·목·금·일 권장 (밤 11시 무료 수다권 리셋 카운트다운, 불금 궁합, 힐러 달토 위로)

#### (5) `daltosaju` DB·`/admin`과 100% 연동되는 표준 UTM 규칙
`daltosaju.com` 사이트와 `/admin` **SNS · UTM** 탭에 7일 보존 UTM 추적(`dalto_utm` 쿠키 + `localStorage` → `carrot_charge_intents` / `saju_reports` / `saju_wallets` 저장 및 `Winning Hook` 집계)이 이미 구축되어 있으므로, Postflow가 생성하는 모든 링크에 아래 정확한 규격을 자동 부착해줘.
- **표준 URL 규격:**
  `https://daltosaju.com/?start={start_target}&utm_source={platform}&utm_medium=organic&utm_campaign={pillar_id}&utm_content={yyyyMMdd}_{postId}`
  - `start`: 랜딩 딥링크 (`today`, `catcher`, `lifetime`, `newyear2027`, `compat`, `love`, `chat`, `taekil`, `exam`, `daeun` — `chat`일 때 선택 `&persona=fact|master|warm|strategist`)
  - `utm_source`: 소문자 통일 (`threads`, `instagram`, `youtube`, `tiktok`, `x`, `naver`, `kakao`, 최대 80자)
  - `utm_medium`: 소문자 (`organic`, 최대 80자)
  - `utm_campaign`: 위 7대 필라 ID (`mon_990_unboxing`, `tue_10stems_card`, `wed_joseon_rank`, `thu_4persona_vs`, `fri_compat_destiny`, `sat_hidden_collection`, `sun_23kst_healer`, 최대 120자)
  - `utm_content`: `{yyyyMMdd}_{postId}` (최대 120자 — `/admin`에서 개별 게시물별 실제 당근 충전 주문·매출을 바로 확인하는 키)
- 플랫폼 인사이트(조회·좋아요·댓글·저장·공유) 수집이 가능하면 상위 성과 게시물에 `Winning Hook` 배지를 달아 다음 주 배치 프롬프트에 가중치 반영할 수 있게 해줘.

#### (6) 계정 보호 & 법적·콘텐츠 가드레일
- **금지어/과장 차단:** "100% 적중", "무조건 대박", "로또/주식/코인 수익 보장", "질병 치료/완치", "모든 사주 990원"(대운은 2당근=1,980원) 등 규제 위반·오표기 표현 자동 필터링.
- **AI 참고용 안내 준수:** 과도한 공포 조장·운명 단정 금지, 자기 이해와 즐거움을 위한 참고용 콘텐츠 톤 유지.
- **발행 안전장치:** 채널별 일일 발행 상한, 실패 시 지수 백오프 재시도 + 실패 알림/로그, 동일 게시물 중복 발행 방지(idempotency).

---

### 3. 작업 및 검증 방식
1. 기존 `오늘밤 사주` 및 다른 브랜드 설정이 절대 깨지지 않도록 `달토사주(daltosaju)` 전용 프리셋/모듈로 깔끔하게 분리해 구현해줘.
2. 구현 후 `typecheck`, `test`, `build`를 실행해 검증하고, **실제 7일치 샘플 초안 생성 결과(스레드 본문+첫 댓글 UTM 딥링크, 인스타 파스텔 캐러셀 구성, 유료 화면 캡처/절구 MP4 슬롯 포함)**를 예시로 출력해줘.
```
