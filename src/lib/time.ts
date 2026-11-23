/** The walk runs on the third Saturday of every month. */
export function thirdSaturday(year: number, month: number): Date {
  const first = new Date(year, month, 1);
  const offset = (6 - first.getDay() + 7) % 7; // days until the first Saturday
  return new Date(year, month, 1 + offset + 14);
}

/** The next walk on or after `from` (a walk later today still counts as next). */
export function nextWalk(from: Date = new Date()): Date {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const thisMonth = thirdSaturday(from.getFullYear(), from.getMonth());
  if (thisMonth >= today) return thisMonth;
  return thirdSaturday(from.getFullYear(), from.getMonth() + 1);
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export type DayPart = 'dawn' | 'morning' | 'midday' | 'afternoon' | 'evening';

/** Which part of the day it is, for the "what to look for now" line on Explore. */
export function dayPart(d: Date = new Date()): DayPart {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 10.5) return 'morning';
  if (h >= 10.5 && h < 15.5) return 'midday';
  if (h >= 15.5 && h < 18.5) return 'afternoon';
  return 'evening';
}

/** Great-circle distance in metres. */
export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
