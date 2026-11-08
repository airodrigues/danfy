// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import pt from "../../messages/pt.json";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/pt/privacidade",
  useParams: () => ({ locale: "pt" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { LocaleSwitch } from "../../src/ui/public/LocaleSwitch";

describe("LocaleSwitch", () => {
  afterEach(cleanup);

  it("em /pt/privacidade aponta para /en/privacy", () => {
    render(
      <NextIntlClientProvider locale="pt" messages={pt}>
        <LocaleSwitch />
      </NextIntlClientProvider>,
    );
    const link = screen.getByRole("link", { name: /English/i });
    expect(link.getAttribute("href")).toBe("/en/privacy");
    expect(link.getAttribute("hreflang")).toBe("en");
  });
});
