import { describe, it, expect } from "vitest";
import { emptyDocument, programSubsections, withProgramLayout } from "./content";
describe("program subsection layout", () => {
  it("restores the Full Service fee disclosure while preserving other hidden fields and Payment Schedule order", () => {
    const d = withProgramLayout(emptyDocument(), "Full Service Management", { hidden: ["Platform fee", "Includes"], order: ["Payment Schedule"] });
    const subs = programSubsections(d, "Full Service Management");
    expect(subs[0]?.label).toBe("Payment Schedule");
    const fee=subs.find(s=>s.label==="Platform fee");
    expect(fee?.shown).toBe(true);
    expect(fee?.text).toBe("0% TeeVents platform fee per transaction. The platform is included in the Full Service Management price. Stripe processing, 2.9 percent plus $0.30 per transaction, is separate.");
    expect(subs.filter(s => s.shown).map(s => s.label)).not.toContain("Includes");
  });
  it("places the fee immediately after Limits and before Includes without changing quoted amounts",()=>{
    const d=emptyDocument();
    if(!d.fullService)throw new Error("Missing Full Service pricing");
    d.fullService={...d.fullService,basePrice:3850,paymentTerms:"50% deposit due at agreement ($1,925.00)"};
    const subs=programSubsections(d,"Full Service Management");
    const labels=subs.map(s=>s.label);
    const limits=labels.indexOf("Limits");
    expect(labels[limits+1]).toBe("Platform fee");
    expect(labels.indexOf("Includes")).toBeGreaterThan(limits+1);
    expect(subs.find(s=>s.label==="Price")?.text).toBe("$3,850.00 per event");
    expect(subs.find(s=>s.label==="Payment Schedule")?.text).toBe("50% deposit due at agreement ($1,925.00)");
  });
});
