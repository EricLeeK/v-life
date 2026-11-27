import { expect, it } from "vitest";
import { readModelTurn, streamPayloads, visibleSummary } from "./chatStream";

it("only reveals decoded root summary text, including partial escape sequences", () => {
  const prefix = '{"operations":[{"data":{"summary":"private"}}],"summary":"';
  expect(visibleSummary(prefix)).toBe("");
  expect(visibleSummary(prefix + "你好\\u4")).toBe("你好");
  expect(visibleSummary(prefix + '你好\\u4e16\\n\\"')).toBe('你好世\n"');
});

it("decodes split UTF-8 and reconstructs fragmented provider tool calls", async () => {
  const wire = [
    { choices: [{ delta: { content: '{"summary":"你好' } }] },
    {
      choices: [{
        delta: {
          content: '世界"}',
          tool_calls: [{ index: 0, id: "tool", function: { name: "read_data", arguments: '{"mod' } }],
        },
      }],
    },
    {
      choices: [{
        delta: { tool_calls: [{ index: 0, function: { arguments: 'ule":"todo"}' } }] },
        finish_reason: "tool_calls",
      }],
    },
  ].map((item) => "data: " + JSON.stringify(item) + "\r\n\r\n").join("");
  const bytes = new TextEncoder().encode(wire);
  const response = new Response(
    new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
        controller.close();
      },
    }),
  );
  const chunks: string[] = [];
  const result = await readModelTurn(response, (chunk) => chunks.push(chunk));
  expect(chunks).toEqual(["你好", "世界"]);
  expect(result.choices[0].message.tool_calls?.[0].function.arguments).toBe('{"module":"todo"}');
});

it("fails a truncated upstream before its operations can be used", async () => {
  const event = { choices: [{ delta: { content: '{"operations":[],"summary":"partial' } }] };
  await expect(readModelTurn(new Response("data: " + JSON.stringify(event) + "\n\n"), () => {})).rejects
    .toThrow("interrupted");
  const messages = [];
  for await (const frame of streamPayloads(new Response(": heartbeat\n\ndata: 1\n\n"))) messages.push(frame);
  expect(messages).toEqual(["1"]);
});
