export function isDeployedEnvironment(env = process.env) {
    return (env.NODE_ENV === 'production' || env.RENDER === 'true' || env.VERCEL === '1');
}
export function clientOrigin(env = process.env) {
    if (env.CLIENT_URL) {
        try {
            const url = new URL(env.CLIENT_URL.trim());
            const loopback = ['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(url.hostname);
            if (['http:', 'https:'].includes(url.protocol) &&
                !url.username &&
                !url.password &&
                url.pathname === '/' &&
                !url.search &&
                !url.hash &&
                (!isDeployedEnvironment(env) ||
                    (url.protocol === 'https:' && !loopback)))
                return url.origin;
        }
        catch {
        }
    }
    return isDeployedEnvironment(env)
        ? 'https://syncflow-space.vercel.app'
        : 'http://localhost:3001';
}
//# sourceMappingURL=public-origin.js.map