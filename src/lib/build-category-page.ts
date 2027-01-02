import { siteUrl } from "@/lib/site";
import { getCategoryBySlug, getHubIndex } from "@/lib/content";
import { filterByCategory } from "@/lib/related";
import { stripHtml } from "@/lib/shared";
import { inferDescriptionFromHtml } from "@/lib/seo";
import { jsonLdBreadcrumb } from "@/lib/jsonld";
import { categoryFaqSeed } from "@/lib/seoCategory";
import { rewriteWpImagesInHtml } from "@/lib/rewrite-wp-html";

// RC145: distinct search intent and intake information only for the three core product hubs.
const coreCategorySeo: Record<string, { title: string; description: string; intake: string }> = {
  notebook: {
    title: "รับซื้อโน๊ตบุ๊คมือสอง ส่งรูปและสเปกประเมิน | WEBUY HUB",
    description: "ขายโน๊ตบุ๊คมือสอง ส่งรุ่น CPU RAM SSD การ์ดจอ รูปตัวเครื่องและตำหนิทาง LINE @webuy เพื่อประเมินเบื้องต้นก่อนตกลงขาย",
    intake: "ส่งชื่อรุ่นเต็ม CPU, RAM, SSD, GPU และรูปจอ คีย์บอร์ด บานพับ พร้อมแจ้งแบตเตอรี่ ที่ชาร์จ และตำหนิ หากเปิดไม่ติดให้แจ้งอาการแทนการส่งสเปก",
  },
  computer: {
    title: "รับซื้อคอมพิวเตอร์มือสอง คอมประกอบ PC ส่งสเปกประเมิน | WEBUY HUB",
    description: "รับซื้อคอมพิวเตอร์มือสอง คอมตั้งโต๊ะ คอมประกอบและ Gaming PC ส่งสเปกแยกชิ้น รูปสภาพและจำนวนทาง LINE @webuy เพื่อประเมินก่อนขาย",
    intake: "ระบุ CPU, เมนบอร์ด, RAM, SSD/HDD, GPU และ PSU พร้อมรูปสภาพและอาการที่พบ หากขายหลายเครื่องให้แยกรุ่นและจำนวนแต่ละรายการ",
  },
  camera: {
    title: "รับซื้อกล้องมือสอง กล้องและเลนส์ ส่งรูปประเมิน | WEBUY HUB",
    description: "ขายกล้องมือสอง DSLR Mirrorless และเลนส์ ส่งรุ่นบอดี้ เลนส์ รูปสภาพและอุปกรณ์ทาง LINE @webuy เพื่อประเมินเบื้องต้นก่อนขาย",
    intake: "ระบุรุ่นบอดี้ รุ่นเลนส์ อุปกรณ์ที่มี และจำนวนชัตเตอร์หากทราบ ส่งรูปเซนเซอร์หรือเลนส์เฉพาะที่ถ่ายได้อย่างปลอดภัย พร้อมแจ้งรา ฝ้า รอย และอาการผิดปกติ",
  },
};

function toHtml(x: unknown) {
  return String(x ?? "").trim();
}

export type CategoryPageModel = {
  title: string;
  description: string;
  catSlug: string;
  termName: string;
  termDescHtml: string;
  termDescPlain: string;
  coreIntake?: string;
  hubFetchFailed: boolean;
  services: unknown[];
  locations: unknown[];
  prices: unknown[];
  faqs: { q?: string; a?: string; slug?: string; question?: string; title?: string; answer?: string }[];
  breadcrumbJson: unknown;
  faqJson: unknown | null;
  topInternalLinks: { href: string; label: string }[];
};

export async function buildCategoryPageModel(slug: string): Promise<CategoryPageModel | null> {
  const slugParam = String(slug || "").trim();
  if (!slugParam) return null;

  const hubRaw = await getHubIndex();
  const hubFetchFailed = hubRaw === null;
  const data = hubRaw ?? {};
  const term = (await getCategoryBySlug(slugParam)) as {
    slug?: string;
    name?: string;
    description?: unknown;
  } | null;
  if (!term?.slug) return null;

  const catSlug = String(term.slug).trim();
  const termName = String(term.name || catSlug).trim();

  const services = filterByCategory((data as { services?: { nodes?: unknown[] } }).services?.nodes ?? [], catSlug);
  const locations = filterByCategory((data as { locationpages?: { nodes?: unknown[] } }).locationpages?.nodes ?? [], catSlug);
  const prices = filterByCategory((data as { pricemodels?: { nodes?: unknown[] } }).pricemodels?.nodes ?? [], catSlug);

  const seedFaqs = categoryFaqSeed(catSlug, termName);
  const faqs = seedFaqs.filter((x) => x.q && x.a).slice(0, 10);

  const termDescPlain = stripHtml(String(term.description || "")).trim();
  const coreSeo = coreCategorySeo[catSlug];
  const termDescHtml = rewriteWpImagesInHtml(toHtml(term.description));

  const pageUrl = `${siteUrl()}/categories/${catSlug}`;
  const breadcrumbJson = jsonLdBreadcrumb(pageUrl, [
    { name: "WEBUY HUB", url: `${siteUrl()}/` },
    { name: "หมวดสินค้า", url: `${siteUrl()}/categories` },
    { name: termName, url: pageUrl },
  ]);

  // Keep visible FAQ content for users, but do not emit FAQPage markup because
  // Google removed the FAQ rich-result feature in 2026.
  const faqJson = null;

  const fallback = `รวมเนื้อหาในหมวด ${termName}: บริการ พื้นที่ รุ่นและข้อมูลราคาที่เกี่ยวข้อง`;
  const description = coreSeo?.description ?? inferDescriptionFromHtml(term.description, fallback);

  const topInternalLinks = [
    ...services.slice(0, 5).map((s: { slug?: string; title?: string }) => ({
      href: `/services/${s.slug}`,
      label: `บริการ: ${s.title}`,
    })),
    ...locations.slice(0, 5).map((l: { slug?: string; title?: string }) => ({
      href: `/locations/${l.slug}`,
      label: `${l.title}`,
    })),
    ...prices.slice(0, 5).map((p: { slug?: string; title?: string }) => ({
      href: `/prices/${p.slug}`,
      label: `${p.title}`,
    })),
  ].slice(0, 15);

  return {
    title: coreSeo?.title ?? `หมวดสินค้า: ${termName} | WEBUY HUB`,
    description,
    catSlug,
    termName,
    termDescHtml,
    termDescPlain,
    coreIntake: coreSeo?.intake,
    hubFetchFailed,
    services,
    locations,
    prices,
    faqs,
    breadcrumbJson,
    faqJson,
    topInternalLinks,
  };
}
