import { CategoryScreen } from "@/features/guest/menu-screen";

export default function CategoryPage({ params }: PageProps<"/r/[slug]/t/[table]/menu/[category]">) {
  return <CategoryScreen params={params} />;
}
