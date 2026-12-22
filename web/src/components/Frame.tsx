/**
 * A rounded box with a single line around it. The vacancy table, the Add a
 * vacancy form and a tailored CV each sit in one; Profile and My CV use the
 * open blocks of Section instead.
 */
export default function Frame({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl border border-line bg-surface ${className}`}>{children}</div>
  );
}
