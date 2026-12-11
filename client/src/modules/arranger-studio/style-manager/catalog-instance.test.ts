import { describe, expect, it } from "vitest";
import { createCatalog } from "./catalog-instance";

describe("Style Manager library selection (R06B)", () => {
  it("Admin Dashboard: library 'server' is the server store with no ?library=server and no local fallback", () => {
    for (const search of ["", "?library=local", "?x=1"]) {
      const catalog = createCatalog(search, "server");
      expect(catalog.environment.savesToServer).toBe(true);
      expect(typeof catalog.whoAmI).toBe("function");
    }
  });
  it("Lab: without the explicit choice the URL still decides", () => {
    expect(createCatalog("").environment.savesToServer).toBe(false);
    expect(createCatalog("?library=server").environment.savesToServer).toBe(true);
  });
});
