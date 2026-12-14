import type { NextConfig } from "next";

// Read by vinext. Nearly every page is per-user, realtime data, so pages render dynamically.
// Media is served from R2 through same-origin routes (/media, /api/photos), so no remote images.
const nextConfig: NextConfig = {};

export default nextConfig;
