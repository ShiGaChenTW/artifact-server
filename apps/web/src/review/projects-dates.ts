import {intlLocale} from "@/i18n/locale";

/** A stored instant as an absolute date; tables never show relative time here. */
export function shortDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(intlLocale, {dateStyle: "medium"}).format(date);
}

/** The full stored instant, shown on hover. */
export function fullDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(intlLocale, {dateStyle: "full", timeStyle: "long"}).format(date);
}
