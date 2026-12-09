import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/app/(dashboard)/stores/upload-actions", () => ({ requestUploadTicketAction: vi.fn() }));

import { ImageUploader } from "@/components/forms/image-uploader";
import { LogoField } from "@/components/stores/logo-field";
import { ProductImages } from "@/components/products/product-images";
import { Switch } from "@/components/ui/switch";
import type { UploadsConfig } from "@/lib/domain/uploads";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const STORE = "6f0c5e4a-1d2b-4c3d-8e9f-0a1b2c3d4e5f";
const enabled: UploadsConfig = { enabled: true, storageOrigin: "https://abc.supabase.co", isDev: false };
const disabled: UploadsConfig = { enabled: false, storageOrigin: null, isDev: false };
const noop = () => undefined;

describe("ImageUploader", () => {
  it("renders an accessible drop zone with a picker restricted to the allowed formats", () => {
    const markup = html(<ImageUploader storeId={STORE} purpose="product" value={[]} onChange={noop} max={8} config={enabled} label="Imagens do produto" reorderable />);
    expect(markup).toContain('role="group"');
    expect(markup).toContain('aria-label="Imagens do produto"');
    expect(markup).toContain("Arraste imagens aqui ou");
    expect(markup).toContain("Escolher imagens");
    expect(markup).toContain('type="file"');
    expect(markup).toMatch(/accept="image\/jpeg,image\/png,image\/webp,image\/avif,\.jpg,\.jpeg,\.png,\.webp,\.avif"/);
    expect(markup).toContain("multiple");
    expect(markup).toContain("JPEG, PNG, WebP ou AVIF, até 5 MB cada");
    expect(markup).toContain("0 de 8");
    expect(markup).toContain('aria-live="polite"');
    expect(markup).not.toContain("svg+xml");
  });

  it("shows the current images with position, move and remove buttons (reorderable lists)", () => {
    const urls = ["https://cdn.exemplo.com/a.jpg", "https://cdn.exemplo.com/b.jpg", "https://cdn.exemplo.com/c.jpg"];
    const markup = html(<ImageUploader storeId={STORE} purpose="product" value={urls} onChange={noop} max={8} config={enabled} label="Imagens" reorderable />);
    expect(markup).toContain("Principal");
    expect(markup).toContain("Imagem 2");
    expect(markup).toContain('aria-label="Mover imagem 2 para antes"');
    expect(markup).toContain('aria-label="Mover imagem 2 para depois"');
    expect(markup).toContain('aria-label="Remover imagem 3"');
    expect(markup).toContain("3 de 8");
    // the first image cannot move up, the last cannot move down
    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Mover imagem 1 para antes"|<button[^>]*aria-label="Mover imagem 1 para antes"[^>]*disabled=""/);
    expect(markup).toMatch(/referrerPolicy="no-referrer"/i);
  });

  it("disables the picker at the limit and explains it", () => {
    const urls = Array.from({ length: 2 }, (_, index) => `https://cdn.exemplo.com/${index}.jpg`);
    const markup = html(<ImageUploader storeId={STORE} purpose="product" value={urls} onChange={noop} max={2} config={enabled} label="Imagens" />);
    expect(markup).toContain("limite atingido");
    expect(markup).toMatch(/<input[^>]*disabled=""[^>]*type="file"|<input[^>]*type="file"[^>]*disabled=""/);
  });

  it("is single-image for the logo: no 'multiple', no reorder buttons, 'Imagem atual'", () => {
    const markup = html(<ImageUploader storeId={STORE} purpose="logo" value={["https://cdn.exemplo.com/logo.png"]} onChange={noop} max={1} config={enabled} label="Logo da loja" />);
    expect(markup).toContain("Escolher imagem");
    expect(markup).not.toContain("Escolher imagens");
    expect(markup).not.toMatch(/<input[^>]*multiple/);
    expect(markup).toContain("Imagem atual");
    expect(markup).not.toContain("Mover imagem");
  });

  it("falls back to the URL field with an explanation when uploads are off or there is no store", () => {
    const off = html(<ImageUploader storeId={STORE} purpose="product" value={[]} onChange={noop} max={8} config={disabled} label="Imagens" />);
    expect(off).toContain("ainda não foi habilitado");
    expect(off).not.toContain('type="file"');
    const noStore = html(<ImageUploader storeId={null} purpose="product" value={[]} onChange={noop} max={8} config={enabled} label="Imagens" />);
    expect(noStore).toContain("Crie uma loja");
    expect(noStore).not.toContain('type="file"');
  });
});

describe("ProductImages", () => {
  it("posts the list as JSON in imageUrls, keeps the URL field as an advanced option and states the main image rule", () => {
    const markup = html(<ProductImages defaultUrls={["https://cdn.exemplo.com/a.jpg"]} storeId={STORE} uploads={enabled} />);
    expect(markup).toContain('name="imageUrls"');
    expect(markup).toContain("[&quot;https://cdn.exemplo.com/a.jpg&quot;]");
    expect(markup).toContain("Avançado: adicionar por URL");
    expect(markup).toContain("a primeira é a imagem principal");
    expect(markup).not.toMatch(/<details[^>]*open/);
  });

  it("opens the advanced URL section by default when uploading is unavailable", () => {
    expect(html(<ProductImages storeId={STORE} uploads={disabled} />)).toMatch(/<details[^>]*open/);
    expect(html(<ProductImages storeId={null} uploads={enabled} />)).toMatch(/<details[^>]*open/);
  });

  it("shows a server-side field error", () => {
    expect(html(<ProductImages storeId={STORE} uploads={enabled} error="Imagem inválida" />)).toContain("Imagem inválida");
  });
});

describe("LogoField", () => {
  it("posts the current logo as logoUrl and offers upload plus an advanced URL fallback", () => {
    const markup = html(<LogoField storeId={STORE} defaultUrl="https://cdn.exemplo.com/logo.png" uploads={enabled} />);
    expect(markup).toContain('name="logoUrl"');
    expect(markup).toContain('value="https://cdn.exemplo.com/logo.png"');
    expect(markup).toContain("Escolher imagem");
    expect(markup).toContain("Avançado: usar a URL de uma imagem");
  });

  it("posts an empty logoUrl when there is none (clears it on save)", () => {
    expect(html(<LogoField storeId={STORE} defaultUrl={null} uploads={enabled} />)).toMatch(/name="logoUrl"[^>]*value=""|value=""[^>]*name="logoUrl"/);
  });
});

describe("Switch", () => {
  it("is a native checkbox exposed as a switch, so it posts 'on' and works with the keyboard", () => {
    const markup = html(<Switch name="notifyBuyersOnShipment" defaultChecked aria-describedby="hint" />);
    expect(markup).toContain('type="checkbox"');
    expect(markup).toContain('role="switch"');
    expect(markup).toContain('name="notifyBuyersOnShipment"');
    expect(markup).toContain('checked=""');
    expect(html(<Switch name="x" />)).not.toContain('checked=""');
  });
});
