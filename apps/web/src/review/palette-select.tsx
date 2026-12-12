import {ArrowDown01Icon, PaintBoardIcon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {useState} from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuGroupLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {readerText} from "@/i18n/messages/reader";
import {applyReviewPalette, readReviewPalette, type ReviewPalette} from "./review-palette.ts";

const paletteLabels = {
  borderloop: readerText.palette.borderloop,
  reader: readerText.palette.reader,
} as const satisfies Readonly<Record<ReviewPalette, string>>;

function choosePalette(value: string, setPalette: (palette: ReviewPalette) => void): void {
  const next = value === "borderloop" ? "borderloop" : "reader";
  applyReviewPalette(next);
  setPalette(next);
}

/** The palette's two choices as radio items, named in the interface language. */
function PaletteRadioItems({palette, setPalette}: {readonly palette: ReviewPalette; readonly setPalette: (palette: ReviewPalette) => void}) {
  return (
    <DropdownMenuRadioGroup aria-label={readerText.palette.label} onValueChange={(value: string) => choosePalette(value, setPalette)} value={palette}>
      <DropdownMenuRadioItem closeOnClick={false} value="reader">{paletteLabels.reader}</DropdownMenuRadioItem>
      <DropdownMenuRadioItem closeOnClick={false} value="borderloop">{paletteLabels.borderloop}</DropdownMenuRadioItem>
    </DropdownMenuRadioGroup>
  );
}

/**
 * The palette in the desktop top bar: one themed bar button, its icon and the
 * chosen palette's name, which opens the same menu as every other top-bar
 * control (design critique round 3, Q32). It replaces the native select, which
 * drew the platform's own list in the product's top bar.
 */
export function PaletteSelect({className}: {readonly className?: string}) {
  const [palette, setPalette] = useState<ReviewPalette>(readReviewPalette);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${readerText.palette.label}: ${paletteLabels[palette]}`}
        className={className === undefined ? "as-bar-button as-palette-select" : `as-bar-button as-palette-select ${className}`}
        title={readerText.palette.label}
      >
        <HugeiconsIcon aria-hidden="true" icon={PaintBoardIcon} strokeWidth={1.6} />
        <span className="as-topbar__optional-label">{paletteLabels[palette]}</span>
        <HugeiconsIcon aria-hidden="true" className="as-palette-select__chevron" icon={ArrowDown01Icon} strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="as-topbar-menu">
        <DropdownMenuGroup>
          <DropdownMenuGroupLabel>{readerText.palette.label}</DropdownMenuGroupLabel>
          <PaletteRadioItems palette={palette} setPalette={setPalette} />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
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
      <PaletteRadioItems palette={palette} setPalette={setPalette} />
    </DropdownMenuGroup>
  );
}
