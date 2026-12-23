import { describe, expect, it } from "vitest";

import { SERVER_MESSAGE, serverState } from "./server-status";

describe("serverState", () => {
  it("stays quiet while a quick server answers", () => {
    expect(serverState({ answered: false, failed: false }, false)).toBe("checking");
    expect(serverState({ answered: true, failed: false }, true)).toBe("ready");
    expect(SERVER_MESSAGE.checking).toBeNull();
    expect(SERVER_MESSAGE.ready).toBeNull();
  });

  it("says when the server is waking, and when it never answered", () => {
    expect(serverState({ answered: false, failed: false }, true)).toBe("waking");
    expect(serverState({ answered: false, failed: true }, true)).toBe("down");
    expect(SERVER_MESSAGE.waking).toContain("lessons work now");
    expect(SERVER_MESSAGE.down).toContain("lessons still work");
  });

  it("stays ready if a later check fails", () => {
    expect(serverState({ answered: true, failed: true }, true)).toBe("ready");
  });
});
