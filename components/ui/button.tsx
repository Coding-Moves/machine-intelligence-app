"use client";

import Link from "next/link";
import { useFormStatus } from "react-dom";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from "react";

type ButtonProps = {
  children: ReactNode;
  variant?: "primary" | "secondary";
  href?: string;
  className?: string;
  title?: string;
  disabled?: boolean;
  busy?: boolean;
  busyLabel?: ReactNode;
  target?: AnchorHTMLAttributes<HTMLAnchorElement>["target"];
  rel?: AnchorHTMLAttributes<HTMLAnchorElement>["rel"];
  type?: ButtonHTMLAttributes<HTMLButtonElement>["type"];
  onClick?: ButtonHTMLAttributes<HTMLButtonElement>["onClick"];
};

const base =
  "mi-button inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf disabled:cursor-not-allowed disabled:opacity-55";

export function Button({
  children,
  variant = "primary",
  href,
  className = "",
  title,
  disabled = false,
  busy = false,
  busyLabel,
  target,
  rel,
  type = "button",
  onClick,
}: ButtonProps) {
  const { pending } = useFormStatus();
  const isBusy = busy || pending;
  const isDisabled = disabled || isBusy;
  const style =
    variant === "primary"
      ? "mi-button-primary border-leaf bg-leaf text-white hover:border-leaf-dark hover:bg-leaf-dark"
      : "mi-button-secondary border-line bg-paper text-ink hover:border-leaf hover:text-leaf-dark";
  const classes = base + " " + style + " " + className;
  const content = (
    <>
      {isBusy ? (
        <span className="mi-button-spinner" aria-hidden="true" />
      ) : null}
      <span aria-live={isBusy ? "polite" : undefined}>
        {isBusy ? (busyLabel ?? children) : children}
      </span>
    </>
  );

  if (href) {
    return (
      <Link
        className={classes}
        href={href}
        title={title}
        aria-disabled={isDisabled || undefined}
        aria-busy={isBusy || undefined}
        tabIndex={isDisabled ? -1 : undefined}
        target={target}
        rel={rel}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      className={classes}
      disabled={isDisabled}
      aria-busy={isBusy || undefined}
      onClick={onClick}
      title={title}
      type={type}
    >
      {content}
    </button>
  );
}
