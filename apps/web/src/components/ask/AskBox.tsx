"use client";

import { useId } from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  maxLength: number;
  disabled: boolean;
  busy: boolean;
};

/** Where the question is typed. Enter sends it; Shift+Enter starts a new line. */
export function AskBox({ value, onChange, onSubmit, maxLength, disabled, busy }: Props) {
  const id = useId();
  const empty = value.trim() === "";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && !busy && !empty) onSubmit();
      }}
      className="bg-tile ring-2 ring-edge focus-within:ring-edge"
    >
      <label htmlFor={id} className="sr-only">
        Your question
      </label>
      <textarea
        id={id}
        value={value}
        maxLength={maxLength}
        rows={2}
        disabled={disabled}
        placeholder={disabled ? "Live answers are off right now" : "Ask about the model, a step, or a price…"}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        className="block w-full resize-none bg-transparent px-4 pt-3 text-sm text-ink placeholder:text-soft focus:outline-none disabled:cursor-not-allowed"
      />
      <div className="flex items-center justify-between gap-3 px-3 pb-2.5">
        <span className={`text-xs tabular-nums ${value.length >= maxLength ? "text-ink" : "text-soft"}`}>
          {value.length}/{maxLength}
        </span>
        <button
          type="submit"
          disabled={disabled || busy || empty}
          className="btn btn-main disabled:cursor-not-allowed"
        >
          {busy ? "Answering…" : "Ask"}
        </button>
      </div>
    </form>
  );
}
