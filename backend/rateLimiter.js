const requestCounts = new Map();

const rateLimiter = (req, res, next) => {
    const ip = req.ip || req.connection.remoteAddress;
    const now = Date.now();
    const windowMs = 60 * 1000;
    const limit = 5;

    if (!requestCounts.has(ip)) {
        requestCounts.set(ip, []);
    }

    const timestamps = requestCounts.get(ip);

    const recentTimestamps = timestamps.filter(time => now - time < windowMs);
    requestCounts.set(ip, recentTimestamps);

    if (recentTimestamps.length >= limit) {
        const oldestTimestamp = recentTimestamps[0];
        const remainingMs = windowMs - (now - oldestTimestamp);
        const retryAfterSeconds = Math.ceil(remainingMs / 1000);

        return res.status(429).json({
            error: "Too Many Requests",
            retry_after_seconds: retryAfterSeconds
        });
    }

    recentTimestamps.push(now);
    requestCounts.set(ip, recentTimestamps);

    next();
};

module.exports = rateLimiter;
