const Redis = require("ioredis");

const COUNT_KEY = "sunai:central-visits";
const START_COUNT = 911;
let redisClient;

function getRedisConfig() {
  return {
    url:
      process.env.KV_REST_API_URL
      || process.env.UPSTASH_REDIS_REST_URL,
    token:
      process.env.KV_REST_API_TOKEN
      || process.env.UPSTASH_REDIS_REST_TOKEN,
    redisUrl:
      process.env.REDIS_TLS_URL
      || process.env.REDIS_URL
      || process.env.REDISCLOUD_URL,
  };
}

async function getTcpRedisCount(config, increment) {
  if (!redisClient) {
    redisClient = new Redis(config.redisUrl, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      tls: config.redisUrl.startsWith("rediss://") ? {} : undefined,
    });
  }

  const current = await redisClient.get(COUNT_KEY);
  const parsed = Number.parseInt(current, 10);

  if (!Number.isFinite(parsed)) {
    await redisClient.set(COUNT_KEY, START_COUNT);
    return START_COUNT;
  }

  if (increment) {
    const next = await redisClient.incr(COUNT_KEY);
    return Number.parseInt(next, 10);
  }

  return parsed;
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
    if (redis.redisUrl) {
      const count = await getTcpRedisCount(redis, method === "POST");
      return response.status(200).json({ count });
    }

    if (redis.url && redis.token) {
      const count = method === "POST"
        ? await incrementRedisCount(redis)
        : await getRedisCount(redis);
      return response.status(200).json({ count });
    }

    return response.status(503).json({
      error: "Central counter storage is not configured",
    });
  } catch (error) {
    console.error("Central visit count failed:", error);
    return response.status(503).json({ error: "Central visit counter unavailable" });
  }
};
