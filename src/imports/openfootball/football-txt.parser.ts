/**
 * Разбор формата Football.TXT (openfootball). Чистая функция без обращений к базе:
 * на вход текст файла, на выход матчи и ошибки по строкам.
 */

export type ParsedScore = { home: number; away: number };

export type ParsedMatchStatus = 'scheduled' | 'finished' | 'postponed' | 'cancelled';

export type ParsedMatch = {
  lineNumber: number;
  raw: string;
  round: string | null;
  roundNumber: number | null;
  date: { year: number; month: number; day: number };
  time: { hour: number; minute: number } | null;
  homeTeam: string;
  awayTeam: string;
  status: ParsedMatchStatus;
  fullTime: ParsedScore | null;
  halfTime: ParsedScore | null;
};

export type ParseIssue = { lineNumber: number; raw: string; message: string };

export type ParsedFile = {
  title: string | null;
  startDate: string | null;
  endDate: string | null;
  matches: ParsedMatch[];
  issues: ParseIssue[];
};

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const WEEKDAY = '(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)';
const DATE_LINE = new RegExp(`^${WEEKDAY}\\s+([A-Za-z]{3})\\/?\\s*(\\d{1,2})(?:\\s+(\\d{4}))?$`);
const BRACKET_DATE_LINE = new RegExp(`^\\[${WEEKDAY}\\s+([A-Za-z]{3})\\/(\\d{1,2})(?:\\s+(\\d{4}))?\\]$`);
const META_DATE = /^#\s*Date\s+.*?([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})\s*-\s*\S+\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})/;
const TIME = /^(\d{1,2})[:.](\d{2})\s+/;
const SCORE_TAIL =
  /\s+(\d{1,2})\s*-\s*(\d{1,2})(?:\s*\((\d{1,2})\s*-\s*(\d{1,2})\))?(?:\s+(?:a\.?e\.?t\.?|pen\.?.*))?\s*$/i;
const MARKER_TAIL = /\s*\[(cancelled|canceled|postponed|abandoned|annulled)\]\s*$/i;
const SCORE_MIDDLE = /^(.+?)\s+(\d{1,2})-(\d{1,2})(?:\s*\((\d{1,2})-(\d{1,2})\))?\s+(.+)$/;
const TEAMS_SEPARATOR = /\s+v\s+|\s+vs\.?\s+|\s+-\s+/i;

const MARKER_STATUS: Record<string, ParsedMatchStatus> = {
  cancelled: 'cancelled',
  canceled: 'cancelled',
  abandoned: 'cancelled',
  annulled: 'cancelled',
  postponed: 'postponed',
};

const pad = (value: number) => String(value).padStart(2, '0');
const isoDate = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;
const cleanName = (value: string) => value.replace(/\s+/g, ' ').trim();

function validDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function stripMarker(line: string): string {
  return line.replace(/^[^\p{L}\p{N}]+/u, '').trim();
}

export function parseFootballTxt(text: string, fallbackStartYear: number): ParsedFile {
  const result: ParsedFile = { title: null, startDate: null, endDate: null, matches: [], issues: [] };
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);

  let round: string | null = null;
  let roundNumber: number | null = null;
  let year = fallbackStartYear;
  let lastMonth: number | null = null;
  let currentDate: ParsedMatch['date'] | null = null;
  let lastTime: ParsedMatch['time'] = null;

  const issue = (lineNumber: number, raw: string, message: string) =>
    result.issues.push({ lineNumber, raw: raw.slice(0, 500), message });

  lines.forEach((raw, index) => {
    const lineNumber = index + 1;
    const line = raw.replace(/\t/g, '  ');
    const trimmed = line.trim();
    if (!trimmed) return;

    if (trimmed.startsWith('=')) {
      result.title ??= cleanName(trimmed.replace(/^=+/, ''));
      return;
    }

    if (trimmed.startsWith('#')) {
      const meta = META_DATE.exec(trimmed);
      const startMonth = meta ? MONTHS[meta[1].toLowerCase()] : undefined;
      const endMonth = meta ? MONTHS[meta[4].toLowerCase()] : undefined;
      if (meta && startMonth && endMonth) {
        result.startDate = isoDate(Number(meta[3]), startMonth, Number(meta[2]));
        result.endDate = isoDate(Number(meta[6]), endMonth, Number(meta[5]));
        year = Number(meta[3]);
      }
      return;
    }

    const dateMatch = DATE_LINE.exec(trimmed) ?? BRACKET_DATE_LINE.exec(trimmed);
    if (dateMatch) {
      const month = MONTHS[dateMatch[1].toLowerCase()];
      const day = Number(dateMatch[2]);
      if (!month) return issue(lineNumber, raw, `Unknown month "${dateMatch[1]}"`);
      if (dateMatch[3]) year = Number(dateMatch[3]);
      else if (lastMonth !== null && month < lastMonth) year += 1;
      if (!validDate(year, month, day)) return issue(lineNumber, raw, 'Invalid date');
      lastMonth = month;
      currentDate = { year, month, day };
      lastTime = null;
      return;
    }

    const indented = /^\s/.test(line);
    if (!indented) {
      round = stripMarker(trimmed) || null;
      const number = round ? /(\d+)/.exec(round) : null;
      roundNumber = number ? Number(number[1]) : null;
      return;
    }

    if (!currentDate) return issue(lineNumber, raw, 'Match line before any date line');

    let rest = trimmed;
    let time = lastTime;
    const timeMatch = TIME.exec(rest);
    if (timeMatch) {
      const hour = Number(timeMatch[1]);
      const minute = Number(timeMatch[2]);
      if (hour > 23 || minute > 59) return issue(lineNumber, raw, 'Invalid time');
      time = { hour, minute };
      lastTime = time;
      rest = rest.slice(timeMatch[0].length);
    }

    let status: ParsedMatchStatus = 'scheduled';
    let fullTime: ParsedScore | null = null;
    let halfTime: ParsedScore | null = null;
    let homeTeam: string | undefined;
    let awayTeam: string | undefined;

    const marker = MARKER_TAIL.exec(rest);
    if (marker) {
      status = MARKER_STATUS[marker[1].toLowerCase()];
      rest = rest.slice(0, marker.index);
    }

    const tail = SCORE_TAIL.exec(rest);
    if (tail && TEAMS_SEPARATOR.test(rest.slice(0, tail.index))) {
      fullTime = { home: Number(tail[1]), away: Number(tail[2]) };
      if (tail[3] !== undefined) halfTime = { home: Number(tail[3]), away: Number(tail[4]) };
      rest = rest.slice(0, tail.index);
    } else {
      const middle = SCORE_MIDDLE.exec(rest);
      if (middle && !TEAMS_SEPARATOR.test(rest)) {
        homeTeam = middle[1];
        awayTeam = middle[6];
        fullTime = { home: Number(middle[2]), away: Number(middle[3]) };
        if (middle[4] !== undefined) halfTime = { home: Number(middle[4]), away: Number(middle[5]) };
      }
    }

    if (homeTeam === undefined) {
      const parts = rest.split(TEAMS_SEPARATOR);
      if (parts.length !== 2) return issue(lineNumber, raw, 'Cannot find home and away teams');
      [homeTeam, awayTeam] = parts;
    }

    const home = cleanName(homeTeam);
    const away = cleanName(awayTeam ?? '');
    if (!home || !away) return issue(lineNumber, raw, 'Empty team name');
    if (home.toLowerCase() === away.toLowerCase()) return issue(lineNumber, raw, 'Home and away team are the same');
    if (fullTime && status === 'scheduled') status = 'finished';

    result.matches.push({
      lineNumber,
      raw: raw.slice(0, 500),
      round,
      roundNumber,
      date: currentDate,
      time,
      homeTeam: home,
      awayTeam: away,
      status,
      fullTime,
      halfTime,
    });
  });

  return result;
}
