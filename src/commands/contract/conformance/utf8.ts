// UTF-8 text and bytes, as the conformance suite writes and reads them in memory. The written
// record decodes the same way to read a document's `$schema`.

/** UTF-8 text as bytes. */
export function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** UTF-8 bytes as text; bytes that are not UTF-8 throw. */
export function utf8Text(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
