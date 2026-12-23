/** A part of a page: dotted rule, pill on the left, big heading on the right. */
export function Section({
  id,
  label,
  title,
  children,
}: {
  id?: string;
  label: string;
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="mx-auto w-full max-w-7xl px-4 pt-20 md:px-8 md:pt-28"
    >
      <div aria-hidden className="dotted-rule" />
      <div className="grid gap-5 pt-7 pb-10 md:grid-cols-3 md:pb-14">
        <p>
          <span className="pill border border-rule bg-white font-medium">
            {label}
          </span>
        </p>
        <h2 className="text-title tight md:col-span-2 md:text-head">{title}</h2>
      </div>
      {children}
    </section>
  );
}
