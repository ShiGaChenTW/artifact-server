import type {ReactNode} from "react";
import {Menu as MenuPrimitive} from "@base-ui/react/menu";
import {Tick02Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon, type IconSvgElement} from "@hugeicons/react";

import {Kbd} from "@/components/ui/kbd";
import {cn} from "@/lib/utils";

/*
 * Action menus (ARTSV-59.3, after the 21st shadcn Dropdown Menu, built on the
 * base-ui Menu): a trigger, a popup of items that arrow keys, Home/End, typing,
 * Enter and Escape all drive, an optional icon and trailing shortcut per item,
 * separators and radio groups. The look stays the product's `.as-more-menu`.
 */

/** Not modal, like the popovers it replaced: the page stays clickable and a click outside closes it. */
function DropdownMenu({modal = false, ...props}: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root modal={modal} {...props} />;
}
const DropdownMenuTrigger = MenuPrimitive.Trigger;

function DropdownMenuContent({
  align = "end",
  className,
  side = "bottom",
  sideOffset = 6,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<MenuPrimitive.Positioner.Props, "align" | "side" | "sideOffset">) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner align={align} className="as-more-positioner" side={side} sideOffset={sideOffset}>
        <MenuPrimitive.Popup data-slot="dropdown-menu" className={cn("as-more-menu", className)} {...props} />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function ItemBody({children, icon, shortcut}: {
  readonly children: ReactNode;
  readonly icon?: IconSvgElement | undefined;
  readonly shortcut?: string | undefined;
}) {
  return (
    <>
      {icon === undefined ? null : <HugeiconsIcon aria-hidden="true" icon={icon} strokeWidth={1.6} />}
      <span className="as-more-menu__label">{children}</span>
      {shortcut === undefined ? null : <Kbd aria-hidden="true" className="as-more-menu__shortcut">{shortcut}</Kbd>}
    </>
  );
}

type ItemExtras = {
  readonly icon?: IconSvgElement | undefined;
  readonly shortcut?: string | undefined;
};

function DropdownMenuItem({children, className, icon, shortcut, ...props}: MenuPrimitive.Item.Props & ItemExtras) {
  return (
    <MenuPrimitive.Item data-slot="dropdown-menu-item" className={cn("as-more-menu__item", className)} {...props}>
      <ItemBody icon={icon} shortcut={shortcut}>{children}</ItemBody>
    </MenuPrimitive.Item>
  );
}

function DropdownMenuLinkItem({children, className, icon, shortcut, ...props}: MenuPrimitive.LinkItem.Props & ItemExtras) {
  return (
    <MenuPrimitive.LinkItem data-slot="dropdown-menu-item" className={cn("as-more-menu__item", className)} {...props}>
      <ItemBody icon={icon} shortcut={shortcut}>{children}</ItemBody>
    </MenuPrimitive.LinkItem>
  );
}

function DropdownMenuSeparator({className, ...props}: MenuPrimitive.Separator.Props) {
  return <MenuPrimitive.Separator className={cn("as-more-menu__separator", className)} {...props} />;
}

function DropdownMenuGroup(props: MenuPrimitive.Group.Props) {
  return <MenuPrimitive.Group {...props} />;
}

function DropdownMenuGroupLabel({className, ...props}: MenuPrimitive.GroupLabel.Props) {
  return <MenuPrimitive.GroupLabel className={cn("as-more-menu__group-label", className)} {...props} />;
}

const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup;

function DropdownMenuRadioItem({children, className, ...props}: MenuPrimitive.RadioItem.Props) {
  return (
    <MenuPrimitive.RadioItem className={cn("as-more-menu__item as-more-menu__radio", className)} {...props}>
      <span className="as-more-menu__label">{children}</span>
      <MenuPrimitive.RadioItemIndicator className="as-more-menu__indicator">
        <HugeiconsIcon aria-hidden="true" icon={Tick02Icon} strokeWidth={2} />
      </MenuPrimitive.RadioItemIndicator>
    </MenuPrimitive.RadioItem>
  );
}

export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuGroupLabel,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
};
