import {Select as SelectPrimitive} from "@base-ui/react/select";
import {ArrowDown01Icon, Tick02Icon} from "@hugeicons/core-free-icons";
import {HugeiconsIcon} from "@hugeicons/react";
import {useEffect, useState} from "react";

import {cn} from "@/lib/utils";

/** Widths at or below this get the phone's own picker instead of the popup list. */
const phoneQuery = "(max-width: 760px)";

export interface SelectOption {
  readonly disabled?: boolean | undefined;
  readonly label: string;
  readonly value: string;
}

interface SelectProps {
  /** The accessible name, when no `<label htmlFor>` names the control. */
  readonly "aria-label"?: string | undefined;
  readonly className?: string | undefined;
  readonly disabled?: boolean | undefined;
  /** Lets a `<label htmlFor>` name the control. */
  readonly id?: string | undefined;
  readonly onValueChange: (value: string) => void;
  readonly options: readonly SelectOption[];
  readonly size?: "default" | "sm" | undefined;
  readonly value: string;
}

function usePhoneWidth(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia(phoneQuery).matches);
  useEffect(() => {
    const media = window.matchMedia(phoneQuery);
    const update = (): void => setPhone(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return phone;
}

/**
 * The product's select (ARTSV-59.10, after the 21st Origin UI Select, built on
 * the base-ui Select). On a desktop the trigger looks like every input: 32px,
 * the field border, the chosen label and a chevron; its list opens below with a
 * check on the chosen option, and arrow keys, typing, Enter and Escape drive it.
 * At phone width it is the platform's own picker, which suits touch better.
 * Both carry `data-value` with the chosen value.
 */
export function Select({
  "aria-label": ariaLabel,
  className,
  disabled,
  id,
  onValueChange,
  options,
  size = "default",
  value,
}: SelectProps) {
  const phone = usePhoneWidth();
  const chosen = options.find((option) => option.value === value);

  if (phone) {
    return (
      <span className={cn("as-select", className)} data-size={size} data-slot="select">
        <select
          aria-label={ariaLabel}
          className="as-select__native"
          data-value={value}
          disabled={disabled}
          id={id}
          onChange={(event) => onValueChange(event.currentTarget.value)}
          value={value}
        >
          {options.map((option) => (
            <option disabled={option.disabled} key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <HugeiconsIcon aria-hidden="true" className="as-select__chevron" icon={ArrowDown01Icon} size={14} strokeWidth={2} />
      </span>
    );
  }

  return (
    <SelectPrimitive.Root
      disabled={disabled === true}
      items={options}
      modal={false}
      onValueChange={(next) => {
        if (next !== null && next !== value) onValueChange(next);
      }}
      value={value}
    >
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className={cn("as-select", "as-select__trigger", className)}
        data-size={size}
        data-slot="select"
        data-value={value}
        id={id}
      >
        <SelectPrimitive.Value className="as-select__value">
          {() => chosen?.label ?? ""}
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon className="as-select__chevron">
          <HugeiconsIcon aria-hidden="true" icon={ArrowDown01Icon} size={14} strokeWidth={2} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner
          align="start"
          alignItemWithTrigger={false}
          className="as-select-positioner"
          sideOffset={4}
        >
          <SelectPrimitive.Popup className="as-select-popup" data-slot="select-content">
            <SelectPrimitive.List>
              {options.map((option) => (
                <SelectPrimitive.Item
                  className="as-select-item"
                  data-value={option.value}
                  disabled={option.disabled === true}
                  key={option.value}
                  label={option.label}
                  value={option.value}
                >
                  <SelectPrimitive.ItemText className="as-select-item__text">{option.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="as-select-item__indicator">
                    <HugeiconsIcon aria-hidden="true" icon={Tick02Icon} size={14} strokeWidth={2} />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
