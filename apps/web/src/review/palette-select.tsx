import {ArrowDown01Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {useState} from "react";

import {DropdownMenuGroup, DropdownMenuGroupLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem} from "@/components/ui/dropdown-menu";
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
      {/* The word 配色 names this control apart from the light and dark switch beside it. */}
      <span aria-hidden="true" className="as-palette-select__label">{readerText.palette.label}</span>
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

/**
 * The same choice inside a menu, for the phone's More menu (ARTSV-59.3): a
 * labelled radio group, so the palette is picked without leaving the menu.
 */
export function PaletteMenuGroup() {
  const [palette, setPalette] = useState<ReviewPalette>(readReviewPalette);
  return (
    <DropdownMenuGroup>
      <DropdownMenuGroupLabel>{readerText.palette.label}</DropdownMenuGroupLabel>
      <DropdownMenuRadioGroup
        onValueChange={(value: string) => {
          const next = value === "borderloop" ? "borderloop" : "reader";
          applyReviewPalette(next);
          setPalette(next);
        }}
        value={palette}
      >
        <DropdownMenuRadioItem closeOnClick={false} value="reader">{readerText.palette.reader}</DropdownMenuRadioItem>
        <DropdownMenuRadioItem closeOnClick={false} value="borderloop">Borderloop</DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  );
}
