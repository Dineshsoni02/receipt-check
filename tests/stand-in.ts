import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Message, Model } from "@/reader/chat";

export interface Reply {
  status?: number;
  headers?: Record<string, string>;
  /** Sent as the model's answer. */
  content?: string;
  /** Sent as it is. */
  body?: string;
  delayMs?: number;
}

export interface Asked {
  path: string;
  authorization: string | undefined;
  body: { model: string; messages: Message[]; response_format: unknown };
}

/** A local service that speaks the chat API and gives the replies one after the other. */
export async function standIn(replies: Reply[]) {
  const asked: Asked[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString()) as Asked["body"];
      asked.push({ path: request.url ?? "", authorization: request.headers.authorization, body });
      const reply = replies[asked.length - 1] ?? { status: 500 };
      setTimeout(() => {
        response.writeHead(reply.status ?? 200, reply.headers);
        response.end(
          reply.body ??
            JSON.stringify({
              choices: [{ message: { role: "assistant", content: reply.content } }],
              usage: { prompt_tokens: 1200, completion_tokens: 300, total_tokens: 1550 },
            }),
        );
      }, reply.delayMs ?? 0);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const model: Model = {
    apiKey: "test-key",
    baseUrl: `http://127.0.0.1:${port}/v1/`,
    name: "stand-in",
  };
  const close = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return { model, asked, close };
}
