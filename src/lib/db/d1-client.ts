/**
 * Cloudflare D1 HTTP API 轻量客户端（仅服务端运行）
 *
 * 设计考量：
 * - 不依赖 Cloudflare Workers 专属 Runtime，可在本地 Node.js、Netlify Functions 与未来阿里云无缝运行
 * - 统一收口所有 SQL 参数化查询，未来如需切换阿里云 RDS / PostgreSQL，只需替换本底层驱动
 */

export type D1Param = string | number | boolean | null;

export interface D1Statement {
  sql: string;
  params?: D1Param[];
}

export interface D1Meta {
  changed_db?: boolean;
  changes?: number;
  duration?: number;
  last_row_id?: number;
  rows_read?: number;
  rows_written?: number;
}

export interface D1QueryResult<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta?: D1Meta;
}

interface CloudflareApiEnvelope<T> {
  success: boolean;
  errors?: Array<{ code: number; message: string }>;
  messages?: Array<{ code: number; message: string }>;
  result: T;
}

interface D1EnvConfig {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

function getD1Config(): D1EnvConfig | null {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();

  if (!accountId || !databaseId || !apiToken) {
    return null;
  }

  return { accountId, databaseId, apiToken };
}

export function isD1Configured(): boolean {
  return getD1Config() !== null;
}

export function getD1PublicInfo(): {
  configured: boolean;
  databaseIdPresent: boolean;
  accountIdPresent: boolean;
  apiTokenPresent: boolean;
} {
  return {
    configured: isD1Configured(),
    accountIdPresent: Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim()),
    databaseIdPresent: Boolean(process.env.CLOUDFLARE_D1_DATABASE_ID?.trim()),
    apiTokenPresent: Boolean(process.env.CLOUDFLARE_API_TOKEN?.trim()),
  };
}

async function callD1Endpoint<T = Record<string, unknown>>(
  payload: D1Statement | { batch: D1Statement[] }
): Promise<D1QueryResult<T>[]> {
  const config = getD1Config();
  if (!config) {
    throw new Error(
      "Cloudflare D1 未配置：请设置 CLOUDFLARE_ACCOUNT_ID、CLOUDFLARE_D1_DATABASE_ID 与 CLOUDFLARE_API_TOKEN"
    );
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/d1/database/${config.databaseId}/query`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  const data = (await response.json()) as CloudflareApiEnvelope<D1QueryResult<T>[]>;

  if (!response.ok || !data.success) {
    const errDetail =
      data.errors?.map((e) => `[${e.code}] ${e.message}`).join("; ") ||
      `HTTP ${response.status}`;
    throw new Error(`Cloudflare D1 查询失败: ${errDetail}`);
  }

  return Array.isArray(data.result) ? data.result : [];
}

/**
 * 执行单条参数化 SQL 查询并返回行列表
 */
export async function d1Query<T = Record<string, unknown>>(
  sql: string,
  params: D1Param[] = []
): Promise<T[]> {
  const results = await callD1Endpoint<T>({ sql, params });
  return results[0]?.results ?? [];
}

/**
 * 执行单条写入/更新 SQL 并返回影响行数
 */
export async function d1Execute(
  sql: string,
  params: D1Param[] = []
): Promise<{ changes: number; duration: number }> {
  const results = await callD1Endpoint({ sql, params });
  const meta = results[0]?.meta;
  return {
    changes: meta?.changes ?? 0,
    duration: meta?.duration ?? 0,
  };
}

/**
 * 批量执行多条参数化 SQL（D1 会在单次 HTTP 请求内按序执行）
 */
export async function d1Batch<T = Record<string, unknown>>(
  statements: D1Statement[]
): Promise<D1QueryResult<T>[]> {
  if (statements.length === 0) return [];
  return callD1Endpoint<T>({ batch: statements });
}
