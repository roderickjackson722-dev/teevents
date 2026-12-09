import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import ProposalWordingEditor from "./ProposalWordingEditor";
import { ReferencesSection } from "./ProposalExtraPages";
import { documentSchema, emptyDocument, programDetails } from "./content";
import { fullServiceTotals } from "./pricing";

afterEach(cleanup);

function Editor() {
  const [document, setDocument] = useState(emptyDocument);
  return <><ProposalWordingEditor document={document} onChange={setDocument} /><ReferencesSection document={document} /></>;
}

describe("proposal reference editing", () => {
  it("keeps event and gallery URLs separate through the saved payload", () => {
    const document = emptyDocument();
    const first = document.referencesPage?.entries[0];
    if (!first || !document.referencesPage) throw new Error("Missing reference");
    first.photoGalleryUrl = "https://example.org/gallery";
    const saved = documentSchema.parse(JSON.parse(JSON.stringify(document)));
    expect(saved.referencesPage?.entries[0]?.eventPageUrl).toBe("https://www.teevents.golf/t/friends-of-fam");
    expect(saved.referencesPage?.entries[0]?.photoGalleryUrl).toBe("https://example.org/gallery");
  });

  it("allows adding, editing and removing a reference without changing other entries", () => {
    render(<Editor />);
    fireEvent.click(screen.getByRole("button", { name: "Add reference" }));
    const names = screen.getAllByLabelText("Event name");
    const name = names.at(-1);
    if (!name) throw new Error("Missing new reference");
    fireEvent.change(name, { target: { value: "New tournament" } });
    const galleries = screen.getAllByLabelText("Photo gallery URL");
    const gallery = galleries.at(-1);
    if (!gallery) throw new Error("Missing gallery field");
    fireEvent.change(gallery, { target: { value: "https://example.org/new-gallery" } });
    expect(screen.getByRole("link", { name: "https://example.org/new-gallery" }).getAttribute("href")).toBe("https://example.org/new-gallery");
    const entry = name.closest("div.space-y-4");
    if (!(entry instanceof HTMLElement)) throw new Error("Missing reference controls");
    fireEvent.click(within(entry).getByRole("button", { name: "Remove" }));
    expect(screen.queryByRole("link", { name: "https://example.org/new-gallery" })).toBeNull();
    expect(screen.getByRole("link", { name: "https://www.teevents.golf/t/friends-of-fam" })).toBeTruthy();
  }, 20000);

  it("rejects unsafe URLs and accepts empty optional links", () => {
    const document = emptyDocument();
    const first = document.referencesPage?.entries[0];
    if (!first) throw new Error("Missing reference");
    first.eventPageUrl = "javascript:alert(1)";
    expect(documentSchema.safeParse(document).success).toBe(false);
    first.eventPageUrl = "";
    first.photoGalleryUrl = "";
    expect(documentSchema.safeParse(document).success).toBe(true);
  });

  it("sets new management proposal platform fees to 0 without changing the 50% deposit", () => {
    const document = emptyDocument();
    expect(Number(programDetails(document, "Full Service Management")["Platform fee"]?.match(/^(\d+)%/)?.[1])).toBe(0);
    if (!document.fullService) throw new Error("Missing pricing");
    expect(fullServiceTotals(document.fullService)).toEqual({ base: 5000, discount: 0, final: 5000, deposit: 2500, balance: 2500 });
    const old = { ...document };
    delete old.managementPlatformIncluded;
    expect(programDetails(old, "Full Service Management")["Platform fee"]).toContain("6 percent");
  });
});