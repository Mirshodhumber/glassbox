/**
 * Server-Sent Events over fetch. EventSource can only GET; asking a question is a POST, so the
 * stream is read from the response body and parsed here, following the parts of the WHATWG rules
 * the API uses: `event:` and `data:` fields, comments, and any line ending.
 */

export type SseMessage = { event: string; data: string };

export function createSseParser(onMessage: (message: SseMessage) => void) {
  let buffer = "";
  let event = "";
  let data: string[] = [];

  const line = (text: string) => {
    if (text === "") {
      if (data.length) onMessage({ event: event || "message", data: data.join("\n") });
      event = "";
      data = [];
      return;
    }
    if (text.startsWith(":")) return;
    const colon = text.indexOf(":");
    const field = colon === -1 ? text : text.slice(0, colon);
    let value = colon === -1 ? "" : text.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
  };

  return {
    push(chunk: string) {
      buffer += chunk;
      // A trailing "\r" may be the first half of "\r\n": wait for the next chunk to decide.
      const end = buffer.endsWith("\r") ? buffer.length - 1 : buffer.length;
      const lines = buffer.slice(0, end).split(/\r\n|\n|\r/);
      const partial = lines.pop() ?? "";
      for (const text of lines) line(text);
      buffer = partial + buffer.slice(end);
    },
    /** The stream ended. An event without its closing blank line is incomplete and dropped. */
    end() {
      buffer = "";
      event = "";
      data = [];
    },
  };
}

/** Read a response body as Server-Sent Events until it ends. */
export async function readSse(body: ReadableStream<Uint8Array>, onMessage: (message: SseMessage) => void): Promise<void> {
  const parser = createSseParser(onMessage);
  const decoder = new TextDecoder();
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        parser.push(decoder.decode());
        break;
      }
      parser.push(decoder.decode(value, { stream: true }));
    }
  } finally {
    parser.end();
    reader.releaseLock();
  }
}
