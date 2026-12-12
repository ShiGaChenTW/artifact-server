/**
 * The media type a browser upload declares, chosen from the file name's extension (UXR-057).
 *
 * Browsers fill File.type from the operating system's own table, which is empty or wrong for
 * many project files (.md, .ts, .yaml, .jsonl). An upload declares the type the CLI would for
 * the same name, so a file previews the same way however it arrives. This table mirrors the
 * CLI's (src/client/file-publication-client.ts); a test keeps the two identical.
 */
export const mediaTypesByExtension: ReadonlyMap<string, string> = new Map<string, string>([
  [".aac", "audio/aac"],
  [".avif", "image/avif"],
  [".avi", "video/x-msvideo"],
  [".bin", "application/octet-stream"],
  [".bmp", "image/bmp"],
  [".css", "text/css; charset=utf-8"],
  [".csv", "text/csv; charset=utf-8"],
  [".gif", "image/gif"],
  [".gz", "application/gzip"],
  [".htm", "text/html; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".m4a", "audio/mp4"],
  [".md", "text/markdown; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".mov", "video/quicktime"],
  [".mp3", "audio/mpeg"],
  [".mp4", "video/mp4"],
  [".oga", "audio/ogg"],
  [".ogg", "audio/ogg"],
  [".ogv", "video/ogg"],
  [".pdf", "application/pdf"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".tar", "application/x-tar"],
  [".text", "text/plain; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
  [".wasm", "application/wasm"],
  [".wav", "audio/wav"],
  [".webm", "video/webm"],
  [".webp", "image/webp"],
  [".xml", "application/xml; charset=utf-8"],
  [".zip", "application/zip"],
  // Source code and other project text outputs preview as plain text.
  [".bash", "text/plain; charset=utf-8"],
  [".c", "text/plain; charset=utf-8"],
  [".cfg", "text/plain; charset=utf-8"],
  [".conf", "text/plain; charset=utf-8"],
  [".cpp", "text/plain; charset=utf-8"],
  [".cs", "text/plain; charset=utf-8"],
  [".diff", "text/plain; charset=utf-8"],
  [".flac", "audio/flac"],
  [".go", "text/plain; charset=utf-8"],
  [".h", "text/plain; charset=utf-8"],
  [".hpp", "text/plain; charset=utf-8"],
  [".ini", "text/plain; charset=utf-8"],
  [".java", "text/plain; charset=utf-8"],
  [".jsonl", "application/x-ndjson; charset=utf-8"],
  [".jsx", "text/plain; charset=utf-8"],
  [".kt", "text/plain; charset=utf-8"],
  [".log", "text/plain; charset=utf-8"],
  [".markdown", "text/markdown; charset=utf-8"],
  [".ndjson", "application/x-ndjson; charset=utf-8"],
  [".patch", "text/plain; charset=utf-8"],
  [".php", "text/plain; charset=utf-8"],
  [".py", "text/plain; charset=utf-8"],
  [".rb", "text/plain; charset=utf-8"],
  [".rs", "text/plain; charset=utf-8"],
  [".scss", "text/plain; charset=utf-8"],
  [".sh", "text/plain; charset=utf-8"],
  [".sql", "text/plain; charset=utf-8"],
  [".swift", "text/plain; charset=utf-8"],
  [".toml", "text/plain; charset=utf-8"],
  [".ts", "text/plain; charset=utf-8"],
  [".tsv", "text/tab-separated-values; charset=utf-8"],
  [".tsx", "text/plain; charset=utf-8"],
  [".yaml", "application/yaml; charset=utf-8"],
  [".yml", "application/yaml; charset=utf-8"],
  [".zsh", "text/plain; charset=utf-8"],
]);

/** The declared type for a file name: its extension's, else the browser's, else opaque bytes. */
export function uploadMediaType(fileName: string, browserType: string): string {
  const dot = fileName.lastIndexOf(".");
  const extension = dot <= 0 || dot === fileName.length - 1 ? "" : fileName.slice(dot).toLowerCase();
  return mediaTypesByExtension.get(extension) ?? (browserType === "" ? "application/octet-stream" : browserType);
}
