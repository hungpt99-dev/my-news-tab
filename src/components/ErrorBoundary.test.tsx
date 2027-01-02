import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { I18nContext, createTranslator } from "../i18n";
import { ErrorBoundary } from "./ErrorBoundary";

function Boom(): never {
  throw new Error("render exploded");
}

describe("ErrorBoundary", () => {
  it("renders a localized fallback with a reload button when a child throws", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <I18nContext.Provider value={{ language: "vi", region: "VN", t: createTranslator("vi") }}>
        <ErrorBoundary>
          <Boom />
        </ErrorBoundary>
      </I18nContext.Provider>,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("Đã xảy ra lỗi")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeTruthy();
    spy.mockRestore();
  });

  it("renders children when nothing throws", () => {
    render(
      <ErrorBoundary>
        <p>All good</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText("All good")).toBeTruthy();
  });
});
