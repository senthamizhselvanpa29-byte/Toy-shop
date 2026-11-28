import type { Metadata } from "next";
import Image from "next/image";
import type { ReactNode } from "react";
import { AGE_GROUPS, discountPercent, formatPaise, type Locale } from "@toyshop/shared";
import { LocaleLink as Link } from "@/components/i18n/LocaleLink";
import { ProductGrid } from "@/components/shop/ProductGrid";
import { Wave } from "@/components/shop/Wave";
import { buttonClasses, CategoryTile, TobySays } from "@/components/ui";
import { getT } from "@/lib/i18n";
import { localePath } from "@/lib/locales";
import { alternatesFor } from "@/lib/seo";
import { getCategories, getCategoryCounts, getHomeSections, PRICE_RANGES, type ShopProduct } from "@/lib/shop";
import { getShopProfile } from "@/lib/shopProfile";

const ageStyles = ["bg-bubblegum", "bg-sunshine", "bg-mint", "bg-sky", "bg-grape"];
// Single-character emoji only: combined ones (like "student") contain an
// invisible joiner that makes browsers download extra font files.
const ageEmoji = ["👶", "🧒", "👧", "🧑", "🎓"];

// Where the three toy photos sit in the hero, and how they tilt.
const heroSpots = [
  { box: "left-[4%] top-[8%] w-[46%]", tilt: "-6deg", delay: "0s", frame: "bg-sunshine" },
  { box: "right-[2%] top-[0%] w-[42%]", tilt: "5deg", delay: "1.2s", frame: "bg-bubblegum" },
  { box: "left-[28%] bottom-[0%] w-[44%]", tilt: "-2deg", delay: "2.4s", frame: "bg-mint" },
];

// Built ahead of time; refreshed when the owner saves a toy, and at least hourly.
export const revalidate = 3600;

type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { alternates: alternatesFor(locale, "/") };
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  const t = getT(locale);
  const [categories, sections, counts, shop] = await Promise.all([
    getCategories(t.locale),
    getHomeSections(t.locale),
    getCategoryCounts(),
    getShopProfile(t.locale),
  ]);

  // Three toys with photos for the hero: favourites first, then the newest.
  const heroToys = uniqueById([...sections.featured, ...sections.newArrivals])
    .filter((product) => product.images.length > 0)
    .slice(0, 3);
  const bestDeal = Math.max(
    0,
    ...sections.deals.map((product) => (product.mrpPaise ? discountPercent(product.pricePaise, product.mrpPaise) : 0)),
  );

  const perks = [
    ...(shop.freeDeliveryAbovePaise > 0
      ? [{ icon: "🚚", text: t("home.perkFree", { amount: formatPaise(shop.freeDeliveryAbovePaise) }) }]
      : []),
    { icon: "💵", text: t("home.perkCod") },
    { icon: "📱", text: t("home.perkUpi") },
    { icon: "🛡️", text: t("home.perkSafe") },
  ];

  return (
    <div className="flex flex-col gap-16 py-6 sm:py-8">
      {/* ------------------------------------------------------------ Hero */}
      <section className="relative overflow-hidden rounded-bubble bg-gradient-to-br from-sky via-sky to-grape text-ink shadow-soft">
        <Clouds />
        <div className="confetti-dots relative z-10 grid items-center gap-8 px-6 pt-10 pb-20 sm:px-12 sm:pt-14 sm:pb-24 lg:grid-cols-[1.1fr_1fr]">
          <div className="flex flex-col items-center gap-5 text-center lg:items-start lg:text-left">
            <span className="rounded-full bg-white/85 px-4 py-1 text-sm font-bold shadow-soft">🎉 {t("home.badge")}</span>
            <h1 className="pb-3 text-4xl leading-[1.05] font-semibold sm:text-6xl lg:text-7xl">
              {t("home.titleStart")}{" "}
              <span className="relative inline-block text-white drop-shadow-[0_3px_0_rgb(43_42_76_/_0.35)]">
                {t("home.titleEnd")}
                <Squiggle className="absolute -bottom-3 left-0 w-full text-sunshine" />
              </span>
            </h1>
            <p className="max-w-lg text-lg font-semibold text-ink/85 sm:text-xl">{t("home.subtitle")}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/toys" className={buttonClasses("primary", "lg") + " hover:animate-wiggle"}>
                {t("home.shopAll")} 🧸
              </Link>
              {sections.deals.length > 0 && (
                <Link href="/toys?sort=discount" className={buttonClasses("ghost", "lg") + " bg-white/80"}>
                  🏷️ {t("home.seeDeals")}
                </Link>
              )}
            </div>
          </div>

          <div className="relative mx-auto aspect-square w-full max-w-[18rem] sm:max-w-md" aria-hidden>
            {heroToys.length === 3 ? (
              heroToys.map((product, index) => (
                <div
                  key={product.id}
                  className={`toy-float absolute ${heroSpots[index].box}`}
                  style={{ "--tilt": heroSpots[index].tilt, animationDelay: heroSpots[index].delay } as React.CSSProperties}
                >
                  <div className={`${heroSpots[index].frame} rounded-[2rem] p-2 shadow-[0_10px_0_rgb(43_42_76_/_0.18)]`}>
                    <div className="relative aspect-square overflow-hidden rounded-[1.6rem] bg-white">
                      <Image
                        src={product.images[0].url}
                        alt=""
                        fill
                        priority={index === 0}
                        sizes="(min-width: 1024px) 220px, 40vw"
                        className="object-cover"
                      />
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="toy-float flex h-full items-center justify-center text-[11rem] leading-none select-none sm:text-[14rem]">
                🧸
              </div>
            )}
            <span className="toy-float absolute -top-2 left-[44%] text-4xl" style={{ animationDelay: "0.6s" }}>
              ⭐
            </span>
            <span className="toy-float absolute right-0 bottom-[18%] text-4xl" style={{ animationDelay: "1.8s" }}>
              🎈
            </span>
          </div>
        </div>

        <ul className="relative z-10 -mt-14 grid grid-cols-2 gap-2 px-4 pb-6 sm:-mt-16 sm:flex sm:flex-wrap sm:justify-center sm:gap-3">
          {perks.map((perk) => (
            <li
              key={perk.text}
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-white px-3 py-2 text-center text-xs leading-tight font-bold shadow-soft sm:gap-2 sm:rounded-full sm:px-4 sm:text-base"
            >
              <span aria-hidden>{perk.icon}</span>
              {perk.text}
            </li>
          ))}
        </ul>
      </section>

      {sections.total === 0 ? (
        <TobySays title={t("home.emptyTitle")}>{t("home.emptyText")}</TobySays>
      ) : (
        <>
          {/* ---------------------------------------------------- Categories */}
          {categories.length > 0 && (
            <Section title={t("home.byCategory")} emoji="🗂️">
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                {categories.map((category) => (
                  <li key={category.id}>
                    <Link
                      href={`/toys?category=${category.slug}`}
                      className="group block rounded-bubble focus-visible:outline-3 focus-visible:outline-sky-dark"
                    >
                      <CategoryTile
                        name={category.name}
                        icon={category.icon}
                        color={category.color}
                        caption={counts.get(category.slug) ? t("home.toysCount", { count: counts.get(category.slug) ?? 0 }) : undefined}
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {sections.featured.length > 0 && (
            <Section title={t("home.favourites")} emoji="⭐" href="/toys" seeAll={t("home.seeAll")}>
              <ProductGrid products={sections.featured} t={t} />
            </Section>
          )}

          {/* ---------------------------------------------------- Gift finder */}
          <section className="relative overflow-hidden rounded-bubble bg-sunshine shadow-soft">
            <div className="confetti-dots grid gap-6 px-6 py-10 sm:px-12 lg:grid-cols-[1fr_1.4fr] lg:items-center">
              <div className="flex flex-col gap-3 text-center lg:text-left">
                <span className="text-6xl" aria-hidden>
                  🎁
                </span>
                <h2 className="text-3xl sm:text-4xl">{t("home.giftTitle")}</h2>
                <p className="text-lg text-ink/80">{t("home.giftText")}</p>
              </div>
              <form action={localePath(t.locale, "/toys")} className="flex flex-col gap-5 rounded-bubble bg-white p-5 shadow-soft sm:p-6">
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 font-heading text-lg">{t("home.giftAge")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {AGE_GROUPS.map((group, index) => (
                      <Chip key={group.id} name="age" value={group.id} defaultChecked={index === 1}>
                        <span aria-hidden>{ageEmoji[index]}</span> {t(`age.${group.id}`)}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 font-heading text-lg">{t("home.giftBudget")}</legend>
                  <div className="flex flex-wrap gap-2">
                    <Chip name="price" value="" defaultChecked>
                      {t("home.giftAnyBudget")}
                    </Chip>
                    {PRICE_RANGES.map((range) => (
                      <Chip key={range.id} name="price" value={range.id}>
                        {t(`price.${range.id}`)}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
                <input type="hidden" name="stock" value="1" />
                <button type="submit" className={buttonClasses("primary", "lg") + " self-start hover:animate-wiggle"}>
                  {t("home.giftGo")} 🎁
                </button>
              </form>
            </div>
          </section>

          {/* ---------------------------------------------------- Deals */}
          {sections.deals.length > 0 && (
            <section className="relative -mx-4 bg-bubblegum/25 px-4 py-2 sm:mx-0 sm:rounded-bubble sm:px-8">
              <Wave className="absolute inset-x-0 -top-6 h-7 w-full text-bubblegum/25 sm:hidden" />
              <div className="flex flex-col gap-5 py-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="inline-block -rotate-2 rounded-full bg-bubblegum-dark px-4 py-1 font-heading text-lg text-white shadow-soft">
                      🔥 {t("home.dealsUpTo", { percent: bestDeal })}
                    </p>
                    <h2 className="mt-3 text-3xl sm:text-4xl">
                      <span aria-hidden>🏷️</span> {t("home.deals")}
                    </h2>
                    <p className="text-ink-soft">{t("home.dealsText")}</p>
                  </div>
                  <Link href="/toys?sort=discount" className="shrink-0 font-bold text-bubblegum-dark hover:underline">
                    {t("home.seeAll")} →
                  </Link>
                </div>
                <ProductGrid products={sections.deals} t={t} />
              </div>
              <Wave className="absolute inset-x-0 -bottom-6 h-7 w-full rotate-180 text-bubblegum/25 sm:hidden" />
            </section>
          )}

          {/* ---------------------------------------------------- Ages */}
          <Section title={t("home.byAge")} emoji="🎂">
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {AGE_GROUPS.map((group, index) => (
                <li key={group.id} className={index === AGE_GROUPS.length - 1 ? "col-span-2 sm:col-span-1" : undefined}>
                  <Link
                    href={`/toys?age=${encodeURIComponent(group.id)}`}
                    className={`${ageStyles[index]} group flex flex-col items-center gap-2 rounded-bubble px-3 py-6 font-heading text-lg shadow-soft transition hover:-translate-y-1`}
                  >
                    <span className="flex size-16 items-center justify-center rounded-full bg-white/70 text-4xl transition-transform group-hover:scale-110 group-hover:-rotate-6" aria-hidden>
                      {ageEmoji[index]}
                    </span>
                    {t(`age.${group.id}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>

          {sections.newArrivals.length > 0 && (
            <Section title={t("home.newArrivals")} emoji="✨" href="/toys?sort=new" seeAll={t("home.seeAll")}>
              <ProductGrid products={sections.newArrivals} t={t} />
            </Section>
          )}
        </>
      )}

      {/* ------------------------------------------------------------ Trust */}
      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { icon: "🛡️", title: t("home.trust1Title"), text: t("home.trust1Text"), color: "bg-mint/30" },
          { icon: "🚚", title: t("home.trust2Title"), text: t("home.trust2Text"), color: "bg-sky/30" },
          { icon: "💳", title: t("home.trust3Title"), text: t("home.trust3Text"), color: "bg-sunshine/40" },
        ].map((item) => (
          <div key={item.title} className="flex items-start gap-4 rounded-bubble bg-white p-5 shadow-soft">
            <span className={`flex size-14 shrink-0 items-center justify-center rounded-2xl text-3xl ${item.color}`} aria-hidden>
              {item.icon}
            </span>
            <div>
              <p className="font-heading text-lg">{item.title}</p>
              <p className="text-sm text-ink-soft">{item.text}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

function uniqueById(products: ShopProduct[]): ShopProduct[] {
  const seen = new Set<string>();
  return products.filter((product) => (seen.has(product.id) ? false : (seen.add(product.id), true)));
}

// A pill-shaped radio button (works without JavaScript).
function Chip({
  name,
  value,
  defaultChecked,
  children,
}: {
  name: string;
  value: string;
  defaultChecked?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="cursor-pointer rounded-full border-2 border-ink/15 bg-white px-4 py-2 font-bold transition select-none hover:border-ink/30 has-[:checked]:border-sunshine-dark has-[:checked]:bg-sunshine has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-sky-dark">
      <input type="radio" name={name} value={value} defaultChecked={defaultChecked} className="sr-only" />
      {children}
    </label>
  );
}

function Squiggle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 16" preserveAspectRatio="none" className={className} aria-hidden>
      <path
        d="M2 10 Q 17 2 32 10 T 62 10 T 92 10 T 122 10 T 152 10 T 182 10 T 198 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Clouds() {
  const cloud = "M25 60 a20 20 0 0 1 0-40 a28 28 0 0 1 52-8 a22 22 0 0 1 38 14 a18 18 0 0 1 0 34 z";
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <svg viewBox="0 0 140 70" className="cloud-drift absolute top-4 left-[6%] w-28 text-white/60 sm:w-40">
        <path d={cloud} fill="currentColor" />
      </svg>
      <svg
        viewBox="0 0 140 70"
        className="cloud-drift absolute top-[38%] right-[42%] hidden w-24 text-white/40 lg:block"
        style={{ animationDelay: "-6s" }}
      >
        <path d={cloud} fill="currentColor" />
      </svg>
      <svg
        viewBox="0 0 140 70"
        className="cloud-drift absolute right-[4%] bottom-24 w-32 text-white/50 sm:w-44"
        style={{ animationDelay: "-3s" }}
      >
        <path d={cloud} fill="currentColor" />
      </svg>
    </div>
  );
}

function Section({
  title,
  emoji,
  href,
  seeAll,
  children,
}: {
  title: string;
  emoji: string;
  href?: string;
  seeAll?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <h2 className="relative pb-2 text-2xl sm:text-3xl">
          <span aria-hidden>{emoji}</span> {title}
          <Squiggle className="absolute bottom-0 left-0 h-2.5 w-24 text-sunshine" />
        </h2>
        {href && (
          <Link href={href} className="shrink-0 rounded-full bg-white px-4 py-1.5 font-bold text-sky-dark shadow-soft hover:-translate-y-0.5 transition">
            {seeAll} →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
