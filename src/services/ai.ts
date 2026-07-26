import { Channel, invoke } from "@tauri-apps/api/core";
import type { AIConnection, AIStreamEvent, ChatContext } from "../domain/types";
import { isTauriRuntime, type Repository } from "./repository";

const credentialKey = "default";

export async function loadAIConnection(
  repository: Repository,
): Promise<AIConnection> {
  const connection = await repository.getAIConnection();
  if (!isTauriRuntime()) {
    return connection;
  }
  const hasApiKey = await invoke<boolean>("has_api_key", {
    credentialKey: connection.credentialKey ?? credentialKey,
  });
  return {
    ...connection,
    credentialKey: hasApiKey
      ? (connection.credentialKey ?? credentialKey)
      : connection.credentialKey,
    hasApiKey,
  };
}

export async function saveAIConnection(
  repository: Repository,
  connection: AIConnection,
  apiKey: string,
): Promise<AIConnection> {
  const normalized: AIConnection = {
    ...connection,
    baseUrl: connection.baseUrl.replace(/\/+$/, ""),
    credentialKey:
      apiKey || connection.hasApiKey
        ? (connection.credentialKey ?? credentialKey)
        : null,
  };

  if (isTauriRuntime() && apiKey) {
    await invoke("save_api_key", {
      credentialKey: normalized.credentialKey,
      apiKey,
    });
  }

  const saved = await repository.saveAIConnection({
    ...normalized,
    hasApiKey: apiKey ? true : normalized.hasApiKey,
  });
  return { ...saved, hasApiKey: apiKey ? true : normalized.hasApiKey };
}

export async function removeApiKey(
  repository: Repository,
  connection: AIConnection,
): Promise<AIConnection> {
  if (isTauriRuntime() && connection.credentialKey) {
    await invoke("delete_api_key", {
      credentialKey: connection.credentialKey,
    });
  }
  return repository.saveAIConnection({
    ...connection,
    credentialKey: null,
    hasApiKey: false,
  });
}

export async function testAIConnection(
  connection: AIConnection,
): Promise<string> {
  if (!isTauriRuntime()) {
    await new Promise((resolve) => window.setTimeout(resolve, 450));
    return "開発プレビューの接続設定を確認しました。";
  }
  return invoke<string>("test_ai_connection", {
    connection: {
      baseUrl: connection.baseUrl,
      model: connection.model,
      apiStyle: connection.apiStyle,
      credentialKey: connection.credentialKey,
    },
  });
}

export async function streamAIResponse(
  context: ChatContext,
  onEvent: (event: AIStreamEvent) => void,
): Promise<void> {
  if (!isTauriRuntime()) {
    const response =
      context.quotedText === null
        ? "ノート全体を見ると、事実の記録とあなた自身の問いが交互に置かれています。まず、いちばん引っかかっている問いを一つ選び、その前提を言葉にしてみませんか？"
        : `「${context.quotedText.slice(0, 44)}${context.quotedText.length > 44 ? "…" : ""}」に注目したのですね。ここで使われている言葉を、具体的なコード例に置き換えるとどんな形になりそうでしょう？`;
    for (const chunk of response.match(/.{1,7}/gu) ?? []) {
      await new Promise((resolve) => window.setTimeout(resolve, 45));
      onEvent({ event: "delta", data: chunk });
    }
    onEvent({ event: "done", data: null });
    return;
  }

  const channel = new Channel<AIStreamEvent>();
  channel.onmessage = onEvent;
  await invoke("stream_chat", {
    request: {
      requestId: context.requestId,
      model: context.model,
      baseUrl: context.baseUrl,
      apiStyle: context.apiStyle,
      credentialKey: context.credentialKey,
      notebook: context.notebook,
      quotedText: context.quotedText,
      messages: context.messages,
    },
    onEvent: channel,
  });
}

export async function cancelAIResponse(requestId: string): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  await invoke("cancel_stream", { requestId });
}
