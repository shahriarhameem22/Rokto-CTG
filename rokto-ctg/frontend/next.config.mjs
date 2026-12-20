// The browser only talks to this website. Anything under /api is passed on to the
// FastAPI backend, so the login cookie works on every browser.
const backend = (process.env.BACKEND_URL || "http://localhost:8000").replace(/\/+$/, "");

if (process.env.VERCEL && !process.env.BACKEND_URL) {
  throw new Error("Add BACKEND_URL in Vercel > Settings > Environment Variables (your Render backend address).");
}

export default {
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
  async headers() {
    return [{
      source: "/((?!api/).*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};
