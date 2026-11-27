import { streamPayloads } from "../../supabase/functions/_shared/chatStream";

export async function readTextAnswer(data: unknown, onText: (text: string) => void) {
  if (!(data instanceof Response)) return data;
  let text = "";
  for await (const payload of streamPayloads(data)) {
    const event = JSON.parse(payload);
    if (event.type === "delta" && typeof event.text === "string") {
      text += event.text;
      onText(text);
    } else if (event.type === "done" && typeof event.content === "string") return { content: event.content };
    else if (event.type === "error") throw new Error(event.message);
  }
  throw new Error("回复中断，请重试");
}
