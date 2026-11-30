import { afterEach, describe, expect, it, vi } from "vitest";
import { ago, lowerFirst, qor, roleColor, short } from "./format.js";

describe("format helpers", () => {
  it("shortens long strings and leaves short ones alone", () => {
    expect(short("0x68e5bc90e79fdb8a084b20161047939e1104950d", 8, 6)).toBe("0x68e5bc…04950d");
    expect(short("qor1abc", 8, 6)).toBe("qor1abc");
  });

  it("formats 18-decimal QOR without float drift", () => {
    expect(qor(0n)).toBe("0");
    expect(qor(10n ** 18n)).toBe("1");
    expect(qor(68_775_000_000_000_000_000n)).toBe("68.775");
    expect(qor(1_234_567n * 10n ** 18n)).toBe("1,234,567");
  });

  it("maps Discord role colours, including the uncoloured default", () => {
    expect(roleColor(0xd7ff3a)).toBe("#d7ff3a");
    expect(roleColor(0x0000ff)).toBe("#0000ff");
    expect(roleColor(0)).toBe("#99aab5");
  });

  it("lowers only the first letter, so acronyms survive", () => {
    expect(lowerFirst("Not enough QOR")).toBe("not enough QOR");
    expect(lowerFirst("")).toBe("");
  });
});

describe("ago", () => {
  afterEach(() => vi.useRealTimers());
  it.each([
    [5, "5s ago"],
    [59, "59s ago"],
    [60, "1m ago"],
    [3599, "59m ago"],
    [7200, "2h ago"],
    [3 * 86400, "3d ago"],
    [-30, "0s ago"], // a clock slightly ahead of the chain never shows "in the future"
  ])("%i seconds is %s", (secs, text) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(1_795_890_000_000));
    expect(ago(1_795_890_000 - secs)).toBe(text);
  });
});
