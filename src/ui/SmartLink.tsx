import type { ReactNode } from 'react';
import { isExternalHref, isSafeHref } from '../content/links';

interface SmartLinkProps {
  href: string;
  children: ReactNode;
  className?: string;
  /** Force a new tab for same-origin documents such as the CV. */
  newTab?: boolean;
  /** Extra context for assistive technology, for example the file type. */
  hint?: string;
}

/** The only way content URLs reach the DOM. An unsafe URL degrades to plain text. */
export function SmartLink({ href, children, className, newTab, hint }: SmartLinkProps) {
  if (!isSafeHref(href)) return <span className={className}>{children}</span>;
  const opensTab = newTab ?? isExternalHref(href);
  const notes = [hint, opensTab ? 'opens in a new tab' : undefined].filter(Boolean).join(', ');
  return (
    <a className={className} href={href} {...(opensTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {children}
      {notes && <span className="vh"> ({notes})</span>}
    </a>
  );
}
