import type { SajuReport } from "@/lib/saju-types";

interface CalendarEventInput {
  uid: string;
  title: string;
  description: string;
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour?: number;
  minute?: number;
  durationMinutes?: number;
}

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, "0");
}

function escapeIcsText(text: string): string {
  return (text || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function formatLocalDateTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): string {
  return `${year}${pad2(month)}${pad2(day)}T${pad2(hour)}${pad2(minute)}00`;
}

function formatUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function buildIcsDocument(calName: string, events: CalendarEventInput[]): string {
  const dtStamp = formatUtcStamp(new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DaltoSaju//Fortune Calendar 2027//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
    "X-WR-TIMEZONE:Asia/Seoul",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Seoul",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0900",
    "TZOFFSETTO:+0900",
    "TZNAME:KST",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const ev of events) {
    const startHour = ev.hour ?? 9;
    const startMin = ev.minute ?? 0;
    const durationMin = ev.durationMinutes ?? 60;
    const endTotalMin = startHour * 60 + startMin + durationMin;
    const endHour = Math.min(23, Math.floor(endTotalMin / 60));
    const endMin = endTotalMin % 60;

    lines.push(
      "BEGIN:VEVENT",
      `UID:${ev.uid}@daltosaju.com`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=Asia/Seoul:${formatLocalDateTime(ev.year, ev.month, ev.day, startHour, startMin)}`,
      `DTEND;TZID=Asia/Seoul:${formatLocalDateTime(ev.year, ev.month, ev.day, endHour, endMin)}`,
      `SUMMARY:${escapeIcsText(ev.title)}`,
      `DESCRIPTION:${escapeIcsText(ev.description)}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT15M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(ev.title)}`,
      "END:VALARM",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

function triggerIcsDownload(content: string, fileName: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 2027 정미년 황금 상승 달 TOP 2 + 최대 주의 달 1개를 .ics 캘린더 파일로 원터치 다운로드
 */
export function download2027FortuneIcs(report: SajuReport): number {
  if (!report.monthlyFlow || report.monthlyFlow.length === 0) return 0;

  const sortedHigh = [...report.monthlyFlow].sort((a, b) => b.score - a.score);
  const sortedLow = [...report.monthlyFlow].sort((a, b) => a.score - b.score);
  const best1 = sortedHigh[0];
  const best2 = sortedHigh[1];
  const worst1 = sortedLow[0];
  const userName = report.input.name || "회원";

  const events: CalendarEventInput[] = [];
  if (best1) {
    events.push({
      uid: `dalto-2027-best1-${report.id}-m${best1.month}`,
      title: `🐇 [달토사주 황금달 1위] ${userName}님 ${best1.label} (${best1.score}점 · ${best1.tag})`,
      description: `${best1.note}\n\n추천 수익·기회 경로: ${report.windfallTiming.moneyRoute}\n달토사주: https://www.daltosaju.com`,
      year: 2027,
      month: best1.month,
      day: 1,
      hour: 9,
      minute: 0,
    });
  }
  if (best2 && best2.month !== best1?.month) {
    events.push({
      uid: `dalto-2027-best2-${report.id}-m${best2.month}`,
      title: `✨ [달토사주 황금달 2위] ${userName}님 ${best2.label} (${best2.score}점 · ${best2.tag})`,
      description: `${best2.note}\n\n달토사주: https://www.daltosaju.com`,
      year: 2027,
      month: best2.month,
      day: 1,
      hour: 9,
      minute: 0,
    });
  }
  if (worst1) {
    events.push({
      uid: `dalto-2027-caution-${report.id}-m${worst1.month}`,
      title: `⚠️ [달토사주 주의달] ${userName}님 ${worst1.label} (${worst1.score}점 · ${worst1.tag})`,
      description: `${worst1.note}\n\n방어 수칙: ${report.criticalMistake2027.actionRule}\n달토사주: https://www.daltosaju.com`,
      year: 2027,
      month: worst1.month,
      day: 1,
      hour: 9,
      minute: 0,
    });
  }

  const ics = buildIcsDocument(`달토사주 2027 정미년 운세 (${userName}님)`, events);
  triggerIcsDownload(ics, `daltosaju_2027_fortune.ics`);
  return events.length;
}

function parseKoreanDateLabel(
  label: string
): { year: number; month: number; day: number } | null {
  const fullMatch = label.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (fullMatch) {
    return {
      year: Number(fullMatch[1]),
      month: Number(fullMatch[2]),
      day: Number(fullMatch[3]),
    };
  }
  const mdMatch = label.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (mdMatch) {
    const now = new Date();
    const m = Number(mdMatch[1]);
    const d = Number(mdMatch[2]);
    let y = now.getFullYear();
    if (m < now.getMonth() + 1) y += 1;
    return { year: y, month: m, day: d };
  }
  return null;
}

/**
 * 택일 추천 길일 3선을 .ics 캘린더 파일로 다운로드
 */
export function downloadTaekilDatesIcs(report: SajuReport): number {
  const dates = report.taekilReport?.recommendedDates || [];
  if (dates.length === 0) return 0;

  const userName = report.input.name || "회원";
  const events: CalendarEventInput[] = [];

  dates.forEach((item, idx) => {
    const parsed = parseKoreanDateLabel(item.dateLabel);
    if (!parsed) return;
    events.push({
      uid: `dalto-taekil-${report.id}-${idx + 1}`,
      title: `🍀 [달토사주 대박 길일] ${item.purpose} (${item.ganZhi})`,
      description: `${userName}님 추천 길일: ${item.dateLabel} (${item.ganZhi})\n\n선정 이유: ${item.reason}\n달토사주: https://www.daltosaju.com`,
      year: parsed.year,
      month: parsed.month,
      day: parsed.day,
      hour: 9,
      minute: 0,
    });
  });

  if (events.length === 0) return 0;
  const ics = buildIcsDocument(`달토사주 추천 길일 (${userName}님)`, events);
  triggerIcsDownload(ics, `daltosaju_taekil_dates.ics`);
  return events.length;
}
