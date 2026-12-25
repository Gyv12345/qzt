import { HOME_TEMPLATE } from "@/config/ui-flags";
import ClassicHome from "@/components/home/ClassicHome";
import StoryHome from "@/components/home/StoryHome";
import ExperienceHome from "@/components/home/ExperienceHome";

// 首页 ISR: 每 5 分钟重新生成, 兼顾实时数据与性能。
// (静态导出下仅在构建期生效, 保留原有配置语义)
export const revalidate = 300;

/**
 * 官网首页: 产品体验厅 v3(默认) / 经典模板 / 叙事模板三选一。
 * 切换见 src/config/ui-flags.ts(NEXT_PUBLIC_HOME_TEMPLATE), 旧模板始终保留可回退。
 */
export default function HomePage() {
  if (HOME_TEMPLATE === "classic") return <ClassicHome />;
  if (HOME_TEMPLATE === "story") return <StoryHome />;
  return <ExperienceHome />;
}
