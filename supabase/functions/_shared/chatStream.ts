// Both the provider and the browser transport use one JSON payload per SSE event.
export async function* streamPayloads(response: Response) {
  if (!response.body) throw new Error("Empty response stream");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  let lines: string[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      pending += value ?? "";
      let end: number;
      while ((end = pending.indexOf("\n")) >= 0) {
        const line = pending.slice(0, end).replace(/\r$/, "");
        pending = pending.slice(end + 1);
        if (line.startsWith("data:")) lines.push(line.slice(5).trimStart());
        else if (!line && lines.length) {
          yield lines.join("\n");
          lines = [];
        }
      }
      if (done) break;
    }
    if (pending.startsWith("data:")) lines.push(pending.slice(5).trimStart());
    if (lines.length) yield lines.join("\n");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// Locate only a root-level summary. Tool arguments and operation data stay private.
export function visibleSummary(raw: string): string {
  let depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const char = raw[i];
    if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") depth--;
    else if (char === '"') {
      const start = i;
      while (++i < raw.length && raw[i] !== '"') if (raw[i] === "\\") i++;
      if (depth !== 1 || raw.slice(start, i + 1) !== '"summary"') continue;
      const match = /^\s*:\s*"/.exec(raw.slice(i + 1));
      if (!match) continue;
      const valueStart = i + 1 + match[0].length;
      let end = valueStart;
      while (end < raw.length && raw[end] !== '"') {
        if (raw[end] === "\\") {
          const size = raw[end + 1] === "u" ? 6 : 2;
          if (end + size > raw.length) break;
          end += size;
        } else end++;
      }
      try {
        return JSON.parse('"' + raw.slice(valueStart, end) + '"').replace(/[\uD800-\uDBFF]$/, "");
      } catch {
        return "";
      }
    }
  }
  return "";
}

export async function readModelTurn(response: Response, delta: (text: string) => void, plain = false) {
  let content = "", shown = "", finished = false, usage;
  const calls: { id: string; type: string; function: { name: string; arguments: string } }[] = [];
  for await (const payload of streamPayloads(response)) {
    if (payload === "[DONE]") break;
    const event = JSON.parse(payload);
    if (event.error) throw new Error("AI stream failed");
    usage = event.usage ?? usage;
    const choice = event.choices?.[0];
    if (!choice) continue;
    const part = choice.delta ?? {};
    for (const piece of part.tool_calls ?? []) {
      const call = calls[piece.index] ??= { id: "", type: "function", function: { name: "", arguments: "" } };
      call.id += piece.id ?? "";
      call.function.name += piece.function?.name ?? "";
      call.function.arguments += piece.function?.arguments ?? "";
    }
    if (part.content) {
      content += part.content;
      const summary = plain ? content : visibleSummary(content);
      if (summary.length > shown.length) {
        delta(summary.slice(shown.length));
        shown = summary;
      }
    }
    if (choice.finish_reason === "stop" || choice.finish_reason === "tool_calls") finished = true;
  }
  if (!finished) throw new Error("AI response was interrupted");
  return {
    usage,
    choices: [{ message: { role: "assistant", content, ...(calls.length ? { tool_calls: calls } : {}) } }],
  };
}
