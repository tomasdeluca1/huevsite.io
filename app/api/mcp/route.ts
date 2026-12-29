import { handleMcpHttp } from "@/lib/mcp/http";
import { withApiMonitoring } from "@/lib/observability/sentry-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// Remote MCP (Streamable HTTP, stateless). Auth goes in Authorization: Bearer and is either a
// personal access token (hvst_) or an OAuth 2.1 access token (hvsa_) issued by /api/oauth/*.
async function respond(request: Request) {
  return handleMcpHttp(request);
}

export const GET = withApiMonitoring({ route: "/api/mcp", method: "GET" }, respond);
export const POST = withApiMonitoring({ route: "/api/mcp", method: "POST" }, respond);
export const DELETE = withApiMonitoring({ route: "/api/mcp", method: "DELETE" }, respond);
export const OPTIONS = withApiMonitoring({ route: "/api/mcp", method: "OPTIONS" }, respond);
