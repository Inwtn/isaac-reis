import "server-only";
import type { AnalyticsSummary } from "./analytics-types";

type RedisResult = { result?: unknown; error?: string };
type Command = (string | number)[];
const prefix = "portfolio:analytics:v1";

function redisConnection() {
  return {
    url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN,
  };
}

export function analyticsConfigured() {
  const { url, token } = redisConnection();
  return Boolean(url && token &&
    process.env.ANALYTICS_PASSWORD && process.env.ANALYTICS_SESSION_SECRET);
}

async function redis(commands: Command[]): Promise<unknown[]> {
  const { url, token } = redisConnection();
  if (!url || !token) throw new Error("Analytics storage is not configured");
  const response = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Analytics storage returned ${response.status}`);
  const data = await response.json() as RedisResult[];
  if (!Array.isArray(data) || data.length !== commands.length || data.some(item => item.error)) {
    throw new Error("Analytics storage rejected a command");
  }
  return data.map(item => item.result);
}

function asHash(value: unknown): Record<string, number> {
  if (Array.isArray(value)) {
    const pairs: [string, number][] = [];
    for (let index = 0; index < value.length - 1; index += 2) {
      pairs.push([String(value[index]), Number(value[index + 1]) || 0]);
    }
    return Object.fromEntries(pairs);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([key, count]) => [key, Number(count) || 0]));
}

function ranked(value: unknown, limit = 8) {
  return Object.entries(asHash(value)).map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
}

export async function recordView(input: {
  session: string; path: string; country: string; city: string; source: string;
}) {
  const sessionKey = `${prefix}:session:${input.session}`;
  const firstVisit = (await redis([["SET", sessionKey, "1", "EX", 1800, "NX"]]))[0] === "OK";
  const date = new Date().toISOString().slice(0, 10);
  const commands: Command[] = [
    ["EXPIRE", sessionKey, 1800],
    ["HINCRBY", `${prefix}:totals`, "views", 1],
    ["HINCRBY", `${prefix}:days:${date}`, "views", 1],
    ["HINCRBY", `${prefix}:pages`, input.path, 1],
    ["HINCRBY", `${prefix}:countries`, input.country, 1],
    ["HINCRBY", `${prefix}:cities`, input.city, 1],
  ];
  if (firstVisit) commands.push(
    ["HINCRBY", `${prefix}:totals`, "visits", 1],
    ["HINCRBY", `${prefix}:days:${date}`, "visits", 1],
    ["HINCRBY", `${prefix}:sources`, input.source, 1],
  );
  await redis(commands);
}

export async function getSummary(): Promise<AnalyticsSummary> {
  const dates = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - (6 - offset));
    return date.toISOString().slice(0, 10);
  });
  const [totals, pages, countries, cities, sources, ...days] = await redis([
    ["HGETALL", `${prefix}:totals`],
    ["HGETALL", `${prefix}:pages`],
    ["HGETALL", `${prefix}:countries`],
    ["HGETALL", `${prefix}:cities`],
    ["HGETALL", `${prefix}:sources`],
    ...dates.map(date => ["HGETALL", `${prefix}:days:${date}`]),
  ]);
  const counts = asHash(totals);
  return {
    visits: counts.visits || 0,
    views: counts.views || 0,
    days: dates.map((date, index) => ({ date, visits: asHash(days[index]).visits || 0, views: asHash(days[index]).views || 0 })),
    pages: ranked(pages), countries: ranked(countries), cities: ranked(cities), sources: ranked(sources),
  };
}

export async function allowLogin(key: string): Promise<boolean> {
  const redisKey = `${prefix}:login:${key}`;
  const attempts = Number((await redis([["INCR", redisKey], ["EXPIRE", redisKey, 900]]))[0]);
  return attempts <= 8;
}
