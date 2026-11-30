import { describe, expect, it } from "vitest";
import { webAddresses } from "./web-address";

const address = webAddresses("/outline/");

describe("webAddresses", () => {
  it("puts a degree at /outline/projects/<id>", () => {
    expect(address.list).toBe("/outline/projects");
    expect(address.of("a/b")).toBe("/outline/projects/a%2Fb");
    expect(address.idIn("/outline/projects/AbC123_x")).toBe("AbC123_x");
    expect(address.idIn("/outline/projects/a%2Fb/more")).toBe("a/b");
    expect(address.idIn("/outline/projects")).toBeNull();
    expect(address.idIn("/outline/projects/%E0%A4%A")).toBeNull();
  });

  it("sends every other address to the list", () => {
    expect(address.better("/outline/projects")).toBeNull();
    expect(address.better("/outline/projects/AbC123_x")).toBeNull();
    expect(address.better("/outline/")).toBe("/outline/projects");
    expect(address.better("/outline")).toBe("/outline/projects");
    expect(address.better("/outline/AbC123_x")).toBe("/outline/projects");
  });
});
