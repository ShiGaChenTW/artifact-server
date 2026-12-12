import {describe, expect, test} from "vitest";

import {uploadMediaType, mediaTypesByExtension as browserTable} from "../../apps/web/src/api/upload-media-type.js";
import {mediaTypeForPath, mediaTypesByExtension as cliTable} from "../../src/client/file-publication-client.js";

describe("browser upload media types", () => {
  test("the browser table names exactly the types the CLI declares for the same extensions", () => {
    expect(Object.fromEntries(browserTable)).toEqual(Object.fromEntries(cliTable));
    for (const extension of browserTable.keys()) {
      expect(uploadMediaType(`file${extension.toUpperCase()}`, "")).toBe(mediaTypeForPath(`file${extension}`));
    }
  });

  test("the extension wins over the browser's type; unknown or missing extensions fall back", () => {
    expect(uploadMediaType("notes.md", "text/plain")).toBe("text/markdown; charset=utf-8");
    expect(uploadMediaType("config.yaml", "")).toBe("application/yaml; charset=utf-8");
    expect(uploadMediaType("bundle.custom", "application/vnd.custom")).toBe("application/vnd.custom");
    expect(uploadMediaType("Makefile", "")).toBe("application/octet-stream");
    expect(uploadMediaType(".bashrc", "")).toBe("application/octet-stream");
    expect(uploadMediaType("trailing.", "")).toBe("application/octet-stream");
  });
});
