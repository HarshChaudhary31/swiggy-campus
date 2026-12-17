import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
const buttonVariants = cva(
  "inline-flex items-center justify-center disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-2",
  {
    variants: {
      variant: {
        default: "primary",
        outline: "outline",
        ghost: "hover:bg-neutral-100",
      },
      size: { default: "", sm: "text-sm", icon: "size-10" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);
export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      className={twMerge(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
