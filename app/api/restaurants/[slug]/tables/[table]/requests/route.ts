import { handle, handleRead, readJson } from "@/lib/api-handler";
import { createServiceRequest, getTableService, type ServiceInput } from "@/lib/retention";

export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/requests">) {
  const { slug, table } = await context.params;
  return handleRead(() => getTableService(slug, Number(table)));
}

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/requests">) {
  const { slug, table } = await context.params;
  return handle(async () => createServiceRequest(slug, Number(table), (await readJson(request)) as ServiceInput));
}
