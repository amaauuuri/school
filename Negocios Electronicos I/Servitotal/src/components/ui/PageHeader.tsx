import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: ReactNode;
  align?: "center" | "left";
}

export function PageHeader({
  eyebrow,
  title,
  description,
  children,
  align = "center",
}: PageHeaderProps) {
  return (
    <section className="page-hero">
      <div className="container">
        <div className={`page-hero__inner page-hero__inner--${align}`}>
          {eyebrow && <span className="badge badge--primary">{eyebrow}</span>}
          <h1 className="page-hero__title">{title}</h1>
          {description && <p className="page-hero__description">{description}</p>}
          {children && <div className="page-hero__actions">{children}</div>}
        </div>
      </div>
    </section>
  );
}
