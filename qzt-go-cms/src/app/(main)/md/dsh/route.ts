import { dshToMd, mdResponse } from "@/lib/markdown";
import { IS_TENANT } from "@/config/ui-flags";

/** /md/dsh — DSH 插件介绍 Markdown 镜像(tenant 私有化模式下 404)。 */
export const revalidate = 300;

export function GET() {
  if (IS_TENANT) return new Response("Not Found", { status: 404 });
  return mdResponse(dshToMd());
}
