/** A small flag on an item. Never hidden: showing what failed is the point. */
export function Badge({
  children,
  strong = false,
}: {
  children: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-micro ${strong ? "bg-fg font-medium text-(color:--flag)" : "border border-dashed border-fg/50"}`}
    >
      {children}
    </span>
  );
}

export const Unverified = () => <Badge strong>Unverified</Badge>;
