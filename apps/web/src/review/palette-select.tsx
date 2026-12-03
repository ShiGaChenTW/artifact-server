import {ArrowDown01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {useState} from "react";

import {readerText} from "@/i18n/messages/reader";
import {applyReviewPalette, readReviewPalette, type ReviewPalette} from "./review-palette.ts";

/**
 * Available in every area's existing top bar, including Settings. The select
 * is as wide as its words, with the chevron right after them (UI-34).
 */
export function PaletteSelect({className}: {readonly className?: string}) {
  const [palette, setPalette] = useState<ReviewPalette>(readReviewPalette);
  return (
    <span className={className === undefined ? "as-palette-select" : `as-palette-select ${className}`}>
      <select
        aria-label={readerText.palette.label}
        className="as-bar-button as-palette-select__control"
        onChange={(event) => {
          const next = event.currentTarget.value === "borderloop" ? "borderloop" : "reader";
          applyReviewPalette(next);
          setPalette(next);
        }}
        title={readerText.palette.label}
        value={palette}
      >
        <option value="reader">{readerText.palette.reader}</option>
        <option value="borderloop">Borderloop</option>
      </select>
      <HugeiconsIcon aria-hidden="true" className="as-palette-select__chevron" icon={ArrowDown01Icon} strokeWidth={2} />
    </span>
  );
}
