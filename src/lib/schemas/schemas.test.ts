import { describe, expect, it } from "vitest";
import { parseForm } from "@/lib/actions/form";
import { addShipmentEventSchema, addShipmentSchema, createOrderSchema, paymentLinkSchema, updateShipmentSchema } from "./orders";
import { createProductSchema, parseTagList, publishProductSchema, updateProductSchema } from "./products";
import { createCustomerSchema, updateCustomerSchema } from "./customers";
import { addDomainSchema, createStoreSchema, externalFrontendSchema, paymentCredentialsSchema, updateBannersSchema, updateStoreSchema } from "./stores";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

const U1 = "0b0e4a3c-1c3f-4f4e-9a55-0d2f7a9f1111";
const U2 = "5a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

describe("parseForm", () => {
  it("returns pt-BR field errors keyed by field name", () => {
    const result = parseForm(createCustomerSchema, form({ name: " ", email: "nope", kind: "x" }));
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.failure.fieldErrors).toMatchObject({
      name: "Nome: campo obrigatório.",
      email: "E-mail: informe um endereço válido.",
      kind: "Tipo: escolha varejo ou atacado.",
    });
  });

  it("reports missing fields in Portuguese instead of zod's English default", () => {
    const result = parseForm(createCustomerSchema, form({}));
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.failure.fieldErrors?.name).toBe("Nome: campo obrigatório.");
  });
});

describe("customer schemas", () => {
  it("omits blank optional fields on create and clears them on update", () => {
    const created = parseForm(createCustomerSchema, form({ name: " Ana ", phone: "", email: "", kind: "wholesale" }));
    expect(created).toEqual({ success: true, data: { name: "Ana", phone: undefined, email: undefined, kind: "wholesale" } });

    const updated = parseForm(updateCustomerSchema, form({ name: "Ana", phone: "", email: "", kind: "retail" }));
    expect(updated).toEqual({ success: true, data: { name: "Ana", phone: null, email: null, kind: "retail" } });
  });

  it("validates phone shape like the API", () => {
    expect(parseForm(createCustomerSchema, form({ name: "A", phone: "+55 (11) 91234-5678", kind: "retail" })).success).toBe(true);
    expect(parseForm(createCustomerSchema, form({ name: "A", phone: "12", kind: "retail" })).success).toBe(false);
  });
});

describe("product schemas", () => {
  const base = { sku: "CAM-01", name: "Camiseta", retailPriceCents: "4990", wholesalePriceCents: "", imageUrls: "[]" };

  it("parses cents, optional wholesale price and image list", () => {
    const parsed = parseForm(createProductSchema, form({ ...base, wholesalePriceCents: "3990", imageUrls: JSON.stringify(["https://cdn.exemplo.com/a.png"]), description: "" }));
    expect(parsed).toEqual({
      success: true,
      data: { sku: "CAM-01", name: "Camiseta", description: undefined, retailPriceCents: 4990, wholesalePriceCents: 3990, imageUrls: ["https://cdn.exemplo.com/a.png"] },
    });
  });

  it("accepts uploaded images (local storage URL in development) alongside https ones, keeping the order", () => {
    const urls = ["https://abc.supabase.co/storage/v1/object/public/b/t/s/product/1.jpg", "http://localhost:3401/v1/dev-uploads/t/s/product/2.png", "https://cdn.exemplo.com/3.webp"];
    const parsed = parseForm(createProductSchema, form({ ...base, imageUrls: JSON.stringify(urls) }));
    expect(parsed.success && parsed.data.imageUrls).toEqual(urls);
  });

  it("rejects bad SKUs, non-https images, too many images and wholesale above retail", () => {
    expect(parseForm(createProductSchema, form({ ...base, sku: "com espaço" })).success).toBe(false);
    expect(parseForm(createProductSchema, form({ ...base, imageUrls: JSON.stringify(["http://x.com/a.png"]) })).success).toBe(false);
    const nine = JSON.stringify(Array.from({ length: 9 }, (_, i) => `https://cdn.exemplo.com/${i}.png`));
    expect(parseForm(createProductSchema, form({ ...base, imageUrls: nine })).success).toBe(false);

    const wholesale = parseForm(createProductSchema, form({ ...base, wholesalePriceCents: "9999" }));
    expect(wholesale.success).toBe(false);
    if (!wholesale.success) expect(wholesale.failure.fieldErrors?.wholesalePriceCents).toMatch(/atacado/);
  });

  it("leaves a blank SKU out on create (the API generates one), but requires it on update", () => {
    const blank = parseForm(createProductSchema, form({ ...base, sku: "   " }));
    expect(blank.success && blank.data.sku).toBeUndefined();
    const given = parseForm(createProductSchema, form({ ...base, sku: " PERF-001 " }));
    expect(given.success && given.data.sku).toBe("PERF-001");
    expect(parseForm(updateProductSchema, form({ ...base, sku: "" })).success).toBe(false);
  });

  it("rejects malformed JSON lists and invalid cents", () => {
    expect(parseForm(createProductSchema, form({ ...base, imageUrls: "{oops" })).success).toBe(false);
    expect(parseForm(createProductSchema, form({ ...base, retailPriceCents: "12,5" })).success).toBe(false);
    expect(parseForm(createProductSchema, form({ ...base, retailPriceCents: "" })).success).toBe(false);
  });

  it("maps the active checkbox and clears blank optionals on update", () => {
    const on = parseForm(updateProductSchema, form({ ...base, description: "", active: "on" }));
    expect(on.success && on.data).toMatchObject({ active: true, description: null, wholesalePriceCents: null, brand: null, tags: null });
    const off = parseForm(updateProductSchema, form({ ...base }));
    expect(off.success && off.data.active).toBe(false);
  });

  it("parses comma-separated tags like the API stores them: trimmed, lowercase, unique, no blanks", () => {
    expect(parseTagList(" Masculino ,amadeirado,, MASCULINO , Eau  de   Parfum ,")).toEqual(["masculino", "amadeirado", "eau de parfum"]);
    expect(parseTagList("   ")).toEqual([]);
  });

  it("sends brand and tags only when filled on create, and clears them with null on update", () => {
    const filled = parseForm(createProductSchema, form({ ...base, brand: "  Yves   Saint Laurent ", tags: "Masculino, amadeirado" }));
    expect(filled.success && filled.data).toMatchObject({ brand: "Yves Saint Laurent", tags: ["masculino", "amadeirado"] });
    const blank = parseForm(createProductSchema, form({ ...base, brand: " ", tags: " , " }));
    expect(blank.success && blank.data).toMatchObject({ brand: undefined, tags: undefined });
    const cleared = parseForm(updateProductSchema, form({ ...base, brand: "", tags: "" }));
    expect(cleared.success && cleared.data).toMatchObject({ brand: null, tags: null });
  });

  it("enforces the API limits for brand and tags", () => {
    const error = (values: Record<string, string>) => {
      const parsed = parseForm(createProductSchema, form({ ...base, ...values }));
      return parsed.success ? null : parsed.failure.fieldErrors;
    };
    expect(error({ brand: "a".repeat(80) })).toBeNull();
    expect(error({ brand: "a".repeat(81) })?.brand).toMatch(/Marca: use no máximo 80/);
    expect(error({ tags: "b".repeat(40) })).toBeNull();
    expect(error({ tags: `ok, ${"b".repeat(41)}` })?.tags).toMatch(/no máximo 40 caracteres/);
    const twenty = Array.from({ length: 20 }, (_, i) => `t${i}`).join(",");
    expect(error({ tags: `${twenty}, T0` })).toBeNull();
    expect(error({ tags: `${twenty}, t20` })?.tags).toMatch(/no máximo 20 por produto/);
  });

  it("parses the store publication form", () => {
    const parsed = parseForm(publishProductSchema, form({ storeId: U1, productId: U2, visible: "on", priceCents: "", position: "3" }));
    expect(parsed).toEqual({ success: true, data: { storeId: U1, productId: U2, visible: true, priceCents: null, position: 3 } });
    expect(parseForm(publishProductSchema, form({ storeId: U1, productId: U2, position: "-1" })).success).toBe(false);
  });
});

describe("store schemas", () => {
  it("normalizes the slug and rejects invalid ones with a hint", () => {
    expect(parseForm(createStoreSchema, form({ name: "Minha Loja", slug: " Minha-Loja " }))).toEqual({ success: true, data: { name: "Minha Loja", slug: "minha-loja" } });
    const bad = parseForm(createStoreSchema, form({ name: "Minha Loja", slug: "admin" }));
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.failure.fieldErrors?.slug).toMatch(/reservado/);
    expect(parseForm(createStoreSchema, form({ name: "A", slug: "ok-slug" })).success).toBe(false);
  });

  const settings = {
    storeId: U1,
    name: "Loja",
    slug: "loja",
    status: "active",
    description: "",
    logoUrl: "",
    primaryColor: "",
    contactEmail: "",
    contactPhone: "",
    notifyBuyersOnShipment: "on",
    notifyBuyersOnRefund: "on",
  };

  it("maps the e-mail and WhatsApp switches: on -> true, absent -> false (the form always carries them)", () => {
    const on = parseForm(updateStoreSchema, form(settings));
    expect(on.success && on.data).toMatchObject({ notifyBuyersOnShipment: true, notifyBuyersOnRefund: true, notifyBuyersWhatsappOnOrder: false, notifyBuyersWhatsappOnShipment: false, notifyBuyersWhatsappOnRefund: false, notifyBuyersWhatsappOnUnpaid: false });
    const whatsapp = parseForm(updateStoreSchema, form({ ...settings, notifyBuyersWhatsappOnOrder: "on", notifyBuyersWhatsappOnRefund: "on", notifyBuyersWhatsappOnUnpaid: "on" }));
    expect(whatsapp.success && whatsapp.data).toMatchObject({ notifyBuyersWhatsappOnOrder: true, notifyBuyersWhatsappOnShipment: false, notifyBuyersWhatsappOnRefund: true, notifyBuyersWhatsappOnUnpaid: true });
    const { notifyBuyersOnShipment: _omitted, ...withoutShipment } = settings;
    const shipmentOff = parseForm(updateStoreSchema, form(withoutShipment));
    expect(shipmentOff.success && shipmentOff.data).toMatchObject({ notifyBuyersOnShipment: false, notifyBuyersOnRefund: true });
    const { notifyBuyersOnRefund: _omittedRefund, ...withoutRefund } = settings;
    const refundOff = parseForm(updateStoreSchema, form(withoutRefund));
    expect(refundOff.success && refundOff.data).toMatchObject({ notifyBuyersOnShipment: true, notifyBuyersOnRefund: false });
  });

  it("accepts an uploaded logo from the API's local storage in development but never plain http elsewhere", () => {
    const local = parseForm(updateStoreSchema, form({ ...settings, logoUrl: "http://localhost:3401/v1/dev-uploads/t/s/logo/u.png" }));
    expect(local.success && local.data.logoUrl).toBe("http://localhost:3401/v1/dev-uploads/t/s/logo/u.png");
    expect(parseForm(updateStoreSchema, form({ ...settings, logoUrl: "http://cdn.exemplo.com/l.png" })).success).toBe(false);
    const supabase = parseForm(updateStoreSchema, form({ ...settings, logoUrl: "https://abc.supabase.co/storage/v1/object/public/ponteguai-public/t/s/logo/u.png" }));
    expect(supabase.success).toBe(true);
  });

  it("clears blank settings with null and the contact fields", () => {
    const parsed = parseForm(updateStoreSchema, form({ ...settings, primaryColor: "#0F766E" }));
    expect(parsed.success && parsed.data).toMatchObject({ description: null, logoUrl: null, primaryColor: "#0f766e", contactEmail: null, contactPhone: null, handoffAlertPhone: null });
    expect(parsed.success && "externalFrontendUrl" in parsed.data).toBe(false);
  });

  it("validates the staff alert number like the contact phone: optional, 8-30 digits with + and separators", () => {
    const phone = (handoffAlertPhone: string) => parseForm(updateStoreSchema, form({ ...settings, handoffAlertPhone }));
    const ok = phone(" +55 (45) 98888-7777 ");
    expect(ok.success && ok.data.handoffAlertPhone).toBe("+55 (45) 98888-7777");
    const cleared = phone("");
    expect(cleared.success && cleared.data.handoffAlertPhone).toBeNull();
    const bad = phone("abc");
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.failure.fieldErrors?.handoffAlertPhone).toMatch(/Número para avisos da equipe: use de 8 a 30 dígitos/);
    expect(phone("1".repeat(31)).success).toBe(false);
  });

  it("validates logo, color and contact", () => {
    expect(parseForm(updateStoreSchema, form({ ...settings, logoUrl: "http://x.com/l.png" })).success).toBe(false);
    expect(parseForm(updateStoreSchema, form({ ...settings, primaryColor: "red" })).success).toBe(false);
    expect(parseForm(updateStoreSchema, form({ ...settings, contactEmail: "x" })).success).toBe(false);
    expect(parseForm(updateStoreSchema, form({ ...settings, status: "deleted" })).success).toBe(false);
  });

  it("keeps the main address and the \"also allowed\" list, without repeating the main one, and clears with a blank address", () => {
    const parsed = parseForm(externalFrontendSchema, form({ externalFrontendUrl: " https://Loja.vercel.app/ ", allowedOrigins: JSON.stringify(["https://A.vercel.app/", "https://a.vercel.app", "https://loja.vercel.app", " "]) }));
    expect(parsed.success && parsed.data).toEqual({ externalFrontendUrl: "https://loja.vercel.app", allowedOrigins: ["https://a.vercel.app"] });
    const blank = parseForm(externalFrontendSchema, form({ externalFrontendUrl: "", allowedOrigins: "[]" }));
    expect(blank.success && blank.data).toEqual({ externalFrontendUrl: null, allowedOrigins: [] });
  });

  it("validates the main address and the extra origins (at most 3, only with a main address)", () => {
    const main = "https://loja.exemplo.com";
    const parse = (fields: Record<string, string>) => parseForm(externalFrontendSchema, form({ allowedOrigins: "[]", ...fields })).success;
    expect(parse({ externalFrontendUrl: "https://x.com/path" })).toBe(false);
    expect(parse({ externalFrontendUrl: "https://localhost:3000" })).toBe(false);
    expect(parse({ externalFrontendUrl: main, allowedOrigins: JSON.stringify(["https://x.com/path"]) })).toBe(false);
    expect(parse({ externalFrontendUrl: main, allowedOrigins: JSON.stringify(["https://localhost:3000"]) })).toBe(false);
    const extras = (count: number) => JSON.stringify(Array.from({ length: count }, (_, i) => `https://s${i}.exemplo.com`));
    expect(parse({ externalFrontendUrl: main, allowedOrigins: extras(3) })).toBe(true);
    expect(parse({ externalFrontendUrl: main, allowedOrigins: extras(4) })).toBe(false);
    expect(parse({ allowedOrigins: extras(1) })).toBe(false);
  });

  it("cleans hostnames and requires a real domain", () => {
    expect(parseForm(addDomainSchema, form({ hostname: "HTTPS://Loja.Exemplo.com.br/x" }))).toEqual({ success: true, data: { hostname: "loja.exemplo.com.br" } });
    expect(parseForm(addDomainSchema, form({ hostname: "localhost" })).success).toBe(false);
    expect(parseForm(addDomainSchema, form({ hostname: "" })).success).toBe(false);
  });

  it("validates payment keys without echoing them in errors", () => {
    expect(parseForm(paymentCredentialsSchema, form({ secretKey: " sk_test_0123456789abcdef ", publicKey: "" }))).toEqual({
      success: true,
      data: { secretKey: "sk_test_0123456789abcdef", publicKey: undefined },
    });
    const bad = parseForm(paymentCredentialsSchema, form({ secretKey: "curta com espaço" }));
    expect(bad.success).toBe(false);
    if (!bad.success) expect(JSON.stringify(bad.failure)).not.toContain("curta com espaço");
  });
});

describe("banner schema", () => {
  const banner = { id: null, imageUrl: "https://cdn.exemplo.com/a.jpg", mobileImageUrl: "", alt: "Coleção", title: "", text: "", ctaLabel: "", link: "", tone: "dark", position: "right", active: true, startsAt: null, endsAt: null };
  const parse = (banners: unknown[]) => parseForm(updateBannersSchema, form({ banners: JSON.stringify(banners) }));

  it("turns blank optional fields into null and keeps the order and the ids", () => {
    const result = parse([{ ...banner, id: "keep-this-id", link: " /perfumes ", ctaLabel: "Ver" }, banner]);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.banners).toHaveLength(2);
    expect(result.data.banners[0]).toMatchObject({ id: "keep-this-id", link: "/perfumes", ctaLabel: "Ver", mobileImageUrl: null, title: null, startsAt: null });
    expect(result.data.banners[1]).toMatchObject({ id: null, link: null, ctaLabel: null });
  });

  it("names the banner with the problem, and refuses more than six", () => {
    const bad = parse([banner, { ...banner, link: "javascript:alert(1)" }]);
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.failure.fieldErrors?.banners).toMatch(/^Banner 2: .*link/);
    expect(parse([{ ...banner, alt: "" }]).success).toBe(false);
    expect(parse([{ ...banner, ctaLabel: "Ver" }]).success).toBe(false);
    expect(parse(Array.from({ length: 7 }, () => banner)).success).toBe(false);
    expect(parse([]).success).toBe(true);
    expect(parseForm(updateBannersSchema, form({ banners: "not json" })).success).toBe(false);
  });
});

describe("order schemas", () => {
  const items = [
    { productId: U2, quantity: 2 },
    { description: "Frete", unitPriceCents: 1500, quantity: 1 },
  ];

  it("accepts catalog and off-catalog lines", () => {
    const parsed = parseForm(createOrderSchema, form({ storeId: U1, customerId: U2, items: JSON.stringify(items), notes: "" }));
    expect(parsed).toEqual({ success: true, data: { storeId: U1, customerId: U2, items, notes: undefined } });
  });

  it("rejects empty orders, bad quantities and unknown line shapes", () => {
    const base = { storeId: U1, customerId: U2 };
    expect(parseForm(createOrderSchema, form({ ...base, items: "[]" })).success).toBe(false);
    expect(parseForm(createOrderSchema, form({ ...base, items: JSON.stringify([{ productId: U2, quantity: 0 }]) })).success).toBe(false);
    expect(parseForm(createOrderSchema, form({ ...base, items: JSON.stringify([{ productId: U2, quantity: 1, unitPriceCents: 1 }]) })).success).toBe(false);
    expect(parseForm(createOrderSchema, form({ storeId: "x", customerId: U2, items: JSON.stringify(items) })).success).toBe(false);
  });

  it("drops zero-quantity lines of a new shipment and requires at least one", () => {
    const ok = parseForm(addShipmentSchema, form({ items: JSON.stringify([{ orderItemId: U1, quantity: 2 }, { orderItemId: U2, quantity: 0 }]), carrier: "Jadlog", trackingCode: "", estimatedDeliveryDate: "2026-12-24" }));
    expect(ok).toEqual({
      success: true,
      data: {
        items: [{ orderItemId: U1, quantity: 2 }],
        carrier: "Jadlog",
        carrierCode: null,
        trackingCode: null,
        estimatedDeliveryDate: "2026-12-24",
        contactName: null,
        contactPhone: null,
        notes: null,
        force: false,
      },
    });
    const empty = parseForm(addShipmentSchema, form({ items: JSON.stringify([{ orderItemId: U1, quantity: 0 }]) }));
    expect(empty.success).toBe(false);
    if (!empty.success) expect(empty.failure.fieldErrors?.items).toMatch(/pelo menos um item/);
  });

  it("validates tracking code, phone, date and status of a shipment update", () => {
    const base = { shipmentId: U1, status: "posted", carrier: "Correios" };
    expect(parseForm(updateShipmentSchema, form({ ...base, trackingCode: "AB123456789BR", contactPhone: "+55 11 91234-5678" })).success).toBe(true);
    expect(parseForm(updateShipmentSchema, form({ ...base, trackingCode: "a" })).success).toBe(false);
    expect(parseForm(updateShipmentSchema, form({ ...base, trackingCode: "ab#12" })).success).toBe(false);
    expect(parseForm(updateShipmentSchema, form({ ...base, contactPhone: "x" })).success).toBe(false);
    expect(parseForm(updateShipmentSchema, form({ ...base, estimatedDeliveryDate: "2026-02-30" })).success).toBe(false);
    expect(parseForm(updateShipmentSchema, form({ ...base, status: "teleported" })).success).toBe(false);
  });

  it("drops spaces of a typed tracking code (the API normalizes the rest) and reads the carrier code and the override", () => {
    const parsed = parseForm(updateShipmentSchema, form({ shipmentId: U1, status: "posted", carrierCode: "correios", carrier: "", trackingCode: " ab 123 456 789 br ", force: "on" }));
    expect(parsed.success && parsed.data).toMatchObject({ carrierCode: "correios", carrier: null, trackingCode: "ab123456789br", force: true });
    const free = parseForm(updateShipmentSchema, form({ shipmentId: U1, status: "posted", carrierCode: "", carrier: "Transportadora Silva" }));
    expect(free.success && free.data).toMatchObject({ carrierCode: null, carrier: "Transportadora Silva", force: false });
    expect(parseForm(updateShipmentSchema, form({ shipmentId: U1, status: "posted", carrierCode: "Correios!" })).success).toBe(false);
  });

  it("validates a manual shipment event: description, optional place, Brasília time (not in the future) and the buyer switch", () => {
    const base = { shipmentId: U1, description: "  Objeto postado na agência  " };
    const parsed = parseForm(addShipmentEventSchema, form({ ...base, location: " Foz do Iguaçu/PR ", occurredAt: "2026-01-02T10:30", visibleToBuyer: "on" }));
    expect(parsed).toEqual({
      success: true,
      data: { shipmentId: U1, description: "Objeto postado na agência", location: "Foz do Iguaçu/PR", occurredAt: "2026-01-02T13:30:00.000Z", visibleToBuyer: true },
    });
    const minimal = parseForm(addShipmentEventSchema, form(base));
    expect(minimal.success && minimal.data).toEqual({ shipmentId: U1, description: "Objeto postado na agência", visibleToBuyer: false });
    expect(parseForm(addShipmentEventSchema, form({ ...base, description: "" })).success).toBe(false);
    expect(parseForm(addShipmentEventSchema, form({ ...base, description: "x".repeat(501) })).success).toBe(false);
    expect(parseForm(addShipmentEventSchema, form({ ...base, location: "x".repeat(201) })).success).toBe(false);
    const future = parseForm(addShipmentEventSchema, form({ ...base, occurredAt: "2999-01-01T10:00" }));
    expect(!future.success && future.failure.fieldErrors?.occurredAt).toMatch(/futuro/);
    expect(parseForm(addShipmentEventSchema, form({ ...base, occurredAt: "ontem" })).success).toBe(false);
  });

  it("parses payment link options", () => {
    expect(parseForm(paymentLinkSchema, form({ acceptedMethods: JSON.stringify(["pix"]), maxInstallments: "3" }))).toEqual({ success: true, data: { acceptedMethods: ["pix"], maxInstallments: 3 } });
    expect(parseForm(paymentLinkSchema, form({ acceptedMethods: "[]", maxInstallments: "1" })).success).toBe(false);
    expect(parseForm(paymentLinkSchema, form({ acceptedMethods: '["pix"]', maxInstallments: "13" })).success).toBe(false);
  });
});
