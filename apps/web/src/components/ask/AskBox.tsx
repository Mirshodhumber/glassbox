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
      className="rounded-xl bg-black/30 ring-1 ring-white/10 focus-within:ring-violet-400/50"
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
        className="block w-full resize-none bg-transparent px-4 pt-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none disabled:cursor-not-allowed"
      />
      <div className="flex items-center justify-between gap-3 px-3 pb-2.5">
        <span className={`text-[11px] tabular-nums ${value.length >= maxLength ? "text-amber-300" : "text-zinc-600"}`}>
          {value.length}/{maxLength}
        </span>
        <button
          type="submit"
          disabled={disabled || busy || empty}
          className="rounded-lg bg-violet-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? "Answering…" : "Ask"}
        </button>
      </div>
    </form>
  );
}
