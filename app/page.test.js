import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "./page";

vi.mock("next/image", () => ({
  default: function MockImage({ src, alt, ...rest }) {
    return React.createElement("img", { src, alt, ...rest });
  },
}));

describe("Home UI integration", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders inputs, summary cards, and charts without validation errors", () => {
    render(React.createElement(Home));
    expect(screen.getByRole("heading", { name: /Familienstiftung-Rechner/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Stiftungskapital bei Gründung/i)).toBeInTheDocument();
    expect(screen.queryByText(/Bitte korrigieren Sie die rot markierten Eingaben/i)).not.toBeInTheDocument();
  });

  it("shows validation message when an invalid negative capital is entered", () => {
    render(React.createElement(Home));
    const capitalInput = screen.getByLabelText(/Stiftungskapital bei Gründung/i);
    fireEvent.change(capitalInput, { target: { value: "-100" } });

    expect(capitalInput).toHaveAttribute("aria-invalid", "true");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/Bitte korrigieren Sie die rot markierten Eingaben/i);

    const jumpButton = screen.getByRole("button", { name: /Stiftungskapital bei Gründung/i });
    fireEvent.click(jumpButton);
    expect(document.activeElement).toBe(capitalInput);
  });

  it("toggles real-estate fields when includeRealEstate checkbox is clicked", () => {
    render(React.createElement(Home));
    expect(screen.queryByLabelText(/Monatliche Miete/i)).not.toBeInTheDocument();

    const realEstateCheckbox = screen.getByLabelText(/Immobilie in die Rechnung einbeziehen/i);
    fireEvent.click(realEstateCheckbox);

    expect(screen.getByLabelText(/Monatliche Miete/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Grunderwerbsteuer \(%\)$/i)).toBeInTheDocument();
  });

  it("saves a scenario to localStorage and displays it in the scenario list", async () => {
    render(React.createElement(Home));
    const nameInput = screen.getByPlaceholderText(/z\. B\. Konservativ/i);
    fireEvent.change(nameInput, { target: { value: "Mein Test-Szenario" } });
    fireEvent.click(screen.getByRole("button", { name: "Szenario speichern" }));

    expect(screen.getByRole("button", { name: /Mein Test-Szenario \(aktiv\)/i })).toBeInTheDocument();
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem("familienstiftung-rechner-v2"));
      expect(stored).not.toBeNull();
      expect(stored.version).toBe(2);
      expect(stored.scenarios.some((s) => s.name === "Mein Test-Szenario")).toBe(true);
    });
  });

  it("triggers window.print when Druckansicht / PDF button is clicked", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    render(React.createElement(Home));
    fireEvent.click(screen.getByRole("button", { name: "Druckansicht / PDF" }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });

  it("exposes accessible name and description on the wealth SVG chart", () => {
    render(React.createElement(Home));
    const chart = screen.getByRole("img", {
      name: /Zeitlicher Verlauf von Stiftungs-, Privat- und Gesamtvermögen/i,
    });
    expect(chart).toBeInTheDocument();
    expect(chart.querySelector("desc")?.textContent).toMatch(/Liniendiagramm/i);
  });

  it("applies preset templates to form state without overwriting saved scenarios", async () => {
    render(React.createElement(Home));
    const nameInput = screen.getByPlaceholderText(/z\. B\. Konservativ/i);
    fireEvent.change(nameInput, { target: { value: "Gespeichertes Szenario" } });
    fireEvent.click(screen.getByRole("button", { name: "Szenario speichern" }));

    fireEvent.click(screen.getByRole("button", { name: "Vorlage: Vermietete Immobilie" }));
    expect(screen.getByLabelText(/Monatliche Miete/i)).toHaveValue(1800);
    expect(screen.getByRole("button", { name: "Gespeichertes Szenario" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Vorlage: Reines ETF-Depot" }));
    expect(screen.getByLabelText(/Stiftungskapital bei Gründung/i)).toHaveValue(150000);
    expect(screen.queryByLabelText(/Monatliche Miete/i)).not.toBeInTheDocument();
  });

  it("renders and dismisses offline badge and PWA update prompt", async () => {
    const originalOnLine = navigator.onLine;
    const originalServiceWorker = navigator.serviceWorker;
    const waitingWorker = { postMessage: vi.fn() };

    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: false,
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        register: vi.fn().mockResolvedValue({
          waiting: waitingWorker,
          addEventListener: vi.fn(),
        }),
      },
    });

    try {
      render(React.createElement(Home));

      expect(await screen.findByText(/Offline-Modus – Berechnungen laufen lokal/i)).toBeInTheDocument();
      expect(await screen.findByText(/Neue Version verfügbar\./i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Offline-Hinweis schließen" }));
      expect(screen.queryByText(/Offline-Modus – Berechnungen laufen lokal/i)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Update-Hinweis schließen" }));
      expect(screen.queryByText(/Neue Version verfügbar\./i)).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        value: originalOnLine,
      });
      Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: originalServiceWorker,
      });
    }
  });
});
