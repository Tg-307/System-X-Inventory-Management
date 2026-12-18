import { env } from "cloudflare:workers";
import { createApi } from "../../../core/api.mjs";

export const dynamic = "force-dynamic";
const dispatch = createApi();
export function GET(request: Request) {
  return dispatch(request, env.DB);
}
export const POST = GET;
