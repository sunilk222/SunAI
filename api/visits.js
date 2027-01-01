const COUNT_KEY = "sunai:central-visits";
const START_COUNT = 911;
const COUNT_API_NAMESPACE = "sunai-live-2027";
const COUNT_API_KEY = "visits";

function getRedisConfig() {
  return {
    url:
      process.env.KV_REST_API_URL
      || process.env.UPSTASH_REDIS_REST_URL,
    token:
      process.env.KV_REST_API_TOKEN
      || process.env.UPSTASH_REDIS_REST_TOKEN,
  };
}

async function redisRequest(config, commands) {
  const response = await fetch(`${config.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
  });
  if (!response.ok) throw new Error(`Redis API returned ${response.status}`);
  return response.json();
}

async function getRedisCount(config) {
  const result = await redisRequest(config, [["GET", COUNT_KEY]]);
  const raw = result?.[0]?.result;
  const count = Number.parseInt(raw, 10);
  return Number.isFinite(count) ? count : START_COUNT;
}

async function incrementRedisCount(config) {
  const script =
    "local c=redis.call('GET',KEYS[1]); "
    + "if not c then c=" + START_COUNT + " else c=c+1 end; "
    + "redis.call('SET',KEYS[1],c); return c";
  const result = await redisRequest(config, [["EVAL", script, "1", COUNT_KEY]]);
  const count = Number(result?.[0]?.result);
  if (!Number.isFinite(count)) throw new Error("Redis returned an invalid count");
  return count;
}

async function countApiRequest(operation) {
  const endpoint = operation === "POST"
    ? `https://api.countapi.xyz/hit/${COUNT_API_NAMESPACE}/${COUNT_API_KEY}`
    : `https://api.countapi.xyz/get/${COUNT_API_NAMESPACE}/${COUNT_API_KEY}`;
  const response = await fetch(endpoint, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) throw new Error(`Count API returned ${response.status}`);
  const data = await response.json();
  const count = Number(data?.value);
  if (!Number.isFinite(count)) throw new Error("Count API returned an invalid count");
  return count + START_COUNT - 1;
}

module.exports = async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store, max-age=0");
  response.setHeader("Content-Type", "application/json");

  const redis = getRedisConfig();
  const method = String(request.method || "GET").toUpperCase();

  if (method !== "GET" && method !== "POST") {
    response.setHeader("Allow", "GET, POST");
    return response.status(405).json({ error: "Method not allowed" });
  }

  try {
    if (redis.url && redis.token) {
      const count = method === "POST"
        ? await incrementRedisCount(redis)
        : await getRedisCount(redis);
      return response.status(200).json({ count });
    }

    const count = await countApiRequest(method);
    return response.status(200).json({ count });
  } catch (error) {
    console.error("Central visit count failed:", error);
    return response.status(503).json({ error: "Central visit counter unavailable" });
  }
};
