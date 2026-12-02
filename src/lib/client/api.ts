export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T & { error?: string; message?: string; fieldErrors?: Record<string, string[]> };
}

/** Same-origin JSON helper for client components. Never throws on HTTP errors. */
export async function apiJson<T = Record<string, unknown>>(
  url: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
    });
    let data: unknown = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }
    return { ok: res.ok, status: res.status, data: data as ApiResult<T>["data"] };
  } catch {
    return {
      ok: false,
      status: 0,
      data: { error: "Serverlə əlaqə qurulmadı. İnternet bağlantınızı yoxlayın." } as ApiResult<T>["data"],
    };
  }
}
