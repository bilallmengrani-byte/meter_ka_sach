import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  className?: string;
};

/**
 * One sheet of bill paper on a cream desk. Two thinner sheets peek out
 * 3px and 6px below it. The grain and bottom curl shadow live on the sheet.
 */
export default function BillSheet({ children, className = "" }: Props) {
  return (
    <div className="bill-stack">
      <span aria-hidden="true" className="bill-under bill-under-far" />
      <span aria-hidden="true" className="bill-under bill-under-near" />
      <article className={`bill-sheet ${className}`}>{children}</article>
    </div>
  );
}
