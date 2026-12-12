import type {IconSvgElement} from "@hugeicons/react";

const stroke = {
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: "1.5",
} as const;

/**
 * A plain keyboard: a rounded body, two rows of keys and a space bar. The
 * library's own keyboard grows an antenna on top that reads as a robot, so the
 * shortcuts entry draws its own.
 */
export const keyboardIcon: IconSvgElement = [
  ["rect", {height: "12", rx: "3", width: "20", x: "2", y: "6", ...stroke, key: "0"}],
  ["path", {d: "M6 10.5H6.01M10 10.5H10.01M14 10.5H14.01M18 10.5H18.01", ...stroke, key: "1"}],
  ["path", {d: "M8 14.5H16", ...stroke, key: "2"}],
];
