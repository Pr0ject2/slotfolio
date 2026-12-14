import Link from "next/link";
import type { CatalogItem } from "@/lib/catalog-query";
import type { SiteLocale } from "@/lib/locales";

const headings = {
  ru: "Игры из каталога",
  en: "Games in the catalogue",
  es: "Juegos del catálogo",
};

export function CatalogueFallback({ items, locale }: { items: CatalogItem[]; locale: SiteLocale }) {
  const prefix = locale === "ru" ? "" : `/${locale}`;
  return (
    <section className="catalog-loading" lang={locale} aria-labelledby="catalogue-preview-title">
      <h2 id="catalogue-preview-title">{headings[locale]}</h2>
      <ul>
        {items.map(item => (
          <li key={item.slug}>
            <Link href={`${prefix}/slots/${item.coverage === "catalog" ? "catalog/" : ""}${item.slug}`} prefetch={false}>
              {item.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
