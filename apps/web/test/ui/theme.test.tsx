// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ThemeToggle } from "../../src/ui/public/ThemeToggle";

function cookieTema(): string | undefined {
  return document.cookie
    .split("; ")
    .find((c) => c.startsWith("danfy-theme="))
    ?.split("=")[1];
}

describe("ThemeToggle", () => {
  beforeEach(() => {
    document.cookie = "danfy-theme=; max-age=0; path=/";
    document.documentElement.removeAttribute("data-theme");
  });
  afterEach(cleanup);

  it("percorre light, dark, system e grava o cookie danfy-theme", () => {
    render(<ThemeToggle initial="system" label="Tema" />);
    const botao = screen.getByRole("button");

    fireEvent.click(botao);
    expect(cookieTema()).toBe("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    fireEvent.click(botao);
    expect(cookieTema()).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    fireEvent.click(botao);
    expect(cookieTema()).toBe("system");
    expect(["light", "dark"]).toContain(document.documentElement.getAttribute("data-theme"));
  });
});
