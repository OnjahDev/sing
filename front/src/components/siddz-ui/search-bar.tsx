"use client";

import {
  useState,
  useEffect,
  useRef,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

const searchBarStyles = `
@keyframes placeholder-slide-up {
  0% {
    transform: translateY(0);
    opacity: 1;
    filter: blur(0px);
  }
  100% {
    transform: translateY(-50%);
    opacity: 0;
    filter: blur(3px);
  }
}

@keyframes placeholder-slide-in {
  0% {
    transform: translateY(50%);
    opacity: 0;
    filter: blur(3px);
  }
  100% {
    transform: translateY(0);
    opacity: 1;
    filter: blur(0px);
  }
}
`;

export type SearchBarProps = {
  placeholders?: string[];
  interval?: number;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
  /** Notifie la valeur courante (préférable pour état contrôlé + bouton effacer). */
  onValueChange?: (value: string) => void;
  onSubmit?: (value: string) => void;
  icon?: ReactNode;
  className?: string;
  inputClassName?: string;
  value?: string;
  defaultValue?: string;
  id?: string;
  name?: string;
  "aria-label"?: string;
  /** Libellé accessibilité du bouton effacer (recherche contrôlée). */
  clearAriaLabel?: string;
};

export function SearchBar({
  placeholders = ["Search...", "Type something...", "What are you looking for?"],
  interval = 3000,
  onChange,
  onValueChange,
  onSubmit,
  icon,
  className = "",
  inputClassName = "",
  value: valueProp,
  defaultValue = "",
  id,
  name,
  "aria-label": ariaLabel,
  clearAriaLabel,
}: SearchBarProps) {
  const isControlled = valueProp !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const displayValue = isControlled ? valueProp : internalValue;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (displayValue) return;

    const timer = window.setInterval(() => {
      setIsAnimating(true);
      window.setTimeout(() => {
        setCurrentIndex((prev) => (prev + 1) % placeholders.length);
        setIsAnimating(false);
      }, 300);
    }, interval);

    return () => window.clearInterval(timer);
  }, [placeholders.length, interval, displayValue]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    if (!isControlled) {
      setInternalValue(next);
    }
    onValueChange?.(next);
    onChange?.(e);
  };

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit?.(displayValue);
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onSubmit?.(displayValue);
    }
  };

  const handleClear = () => {
    if (!isControlled) {
      setInternalValue("");
    }
    onValueChange?.("");
    inputRef.current?.focus();
  };

  return (
    <>
      <style>{searchBarStyles}</style>
      <form
        onSubmit={handleFormSubmit}
        className={cn("relative w-full max-w-lg py-1.5", className)}
      >
        <div
          className={cn(
            "relative flex w-full items-center rounded-full border border-border bg-card/90 px-1 shadow-sm backdrop-blur-sm transition-all duration-300 ease-out",
            "hover:bg-accent/40 focus-within:border-ring focus-within:bg-accent/40 focus-within:ring-2 focus-within:ring-inset focus-within:ring-ring/40",
          )}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center text-muted-foreground">
            {icon ?? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            )}
          </div>

          <div className="relative h-12 flex-1">
            <input
              ref={inputRef}
              id={id}
              name={name}
              type="search"
              role="searchbox"
              value={displayValue}
              onChange={handleChange}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              onKeyDown={handleKeyDown}
              autoComplete="off"
              aria-label={ariaLabel}
              className={cn(
                "h-full w-full bg-transparent pr-4 text-[15px] text-foreground outline-none placeholder-transparent",
                "[&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden",
                inputClassName,
              )}
            />

            {!displayValue && !isFocused && (
              <div className="pointer-events-none absolute inset-0 flex items-center overflow-hidden">
                <span
                  className="text-[15px] text-muted-foreground transition-all duration-300 ease-in-out"
                  style={{
                    animation: isAnimating
                      ? "placeholder-slide-up 0.3s ease-in-out forwards"
                      : "placeholder-slide-in 0.3s ease-in-out forwards",
                  }}
                >
                  {placeholders[currentIndex]}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pr-3">
            {displayValue ? (
              <button
                type="button"
                onClick={handleClear}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                aria-label={clearAriaLabel ?? "Clear search"}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            ) : (
              <kbd className="pointer-events-none hidden items-center gap-1 rounded-md border border-border bg-muted px-2 py-1 font-sans text-muted-foreground text-xs sm:flex">
                <span className="text-[13px]">⌘</span>
                <span>K</span>
              </kbd>
            )}
          </div>
        </div>
      </form>
    </>
  );
}
