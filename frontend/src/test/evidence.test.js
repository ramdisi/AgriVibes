import { describe, expect, it } from "vitest";
import { cite, evidence, metric, status } from "../contracts/evidence.js";

describe("evidence contract", () => {
  it("replaces citation ids with numbered markers or uppercase guide code", () => {
    const sources = [
      { id: "cg-07-rice-35f25c-2", source: "CG-07_rice.pdf", page: 1, text: "" },
      { id: "cg-06-fert-1a12a4-3", source: "CG-06_fert.pdf", page: 3, text: "" },
    ];
    const text = cite(
      "Bg 352 [cg-07-rice-35f25c-2]. Rates [cg-06-fert-5, cg-06-fert-9]. Other [zz-99-q]. Not [this].",
      sources
    );
    expect(text).toBe("Bg 352 [1]. Rates [2]. Other [ZZ-99]. Not [this].");
  });

  it("reports 'Not in the guides' when knowledge finding has found=false", () => {
    expect(status({ summary: "Not covered.", data: { found: false } })).toBe(
      "Not in the guides"
    );
  });

  it("formats data keys and units as readable labels", () => {
    expect(metric("rainfall_last_7_days_mm", 112.0)).toEqual([
      "Rainfall last 7 days",
      "112 mm",
    ]);
    expect(metric("ndvi_change_percentage", -15.2)).toEqual([
      "NDVI change",
      "-15.2%",
    ]);
    expect(metric("current_mean_ndvi", 0.56)).toEqual([
      "Current mean NDVI",
      "0.56",
    ]);
    expect(metric("trend", "significant_decline")).toEqual([
      "Trend",
      "significant decline",
    ]);
    expect(metric("heavy_rain_expected", true)).toEqual([
      "Heavy rain expected",
      "Yes",
    ]);
  });

  it("reports 'No data' when finding data is empty and 'Done' otherwise", () => {
    expect(status({ summary: "Satellite timed out.", data: {} })).toBe("No data");
    expect(
      status({ summary: "46 mm.", data: { rainfall_mm: 46.0 } })
    ).toBe("Done");
  });

  it("formats specialist evidence summary and scalar metrics", () => {
    const out = evidence(
      {
        summary: "Heavy rain. [cg-06-fert-1]",
        data: {
          field_id: "SL-PADDY-MINNERIYA",
          rainfall_last_7_days_mm: 112,
          heavy_rain_expected: true,
        },
      },
      [{ id: "cg-06-fert-1", source: "CG-06.pdf", page: 1, text: "x" }]
    );
    expect(out).toBe(
      "Heavy rain. [1]\n\nRainfall last 7 days **112 mm** · Heavy rain expected **Yes**"
    );
  });
});
