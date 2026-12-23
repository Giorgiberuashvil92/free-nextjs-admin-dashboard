import React from "react";
import {
  BoxCubeIcon,
  BoxIconLine,
  ChatIcon,
  DollarLineIcon,
  FolderIcon,
  GridIcon,
  PageIcon,
  PaperPlaneIcon,
  PieChartIcon,
  UserCircleIcon,
} from "../icons/index";

/** A page link. `path` may carry a query (e.g. a tab of a shared page). */
export type NavLink = {
  name: string;
  path: string;
  /** Other pages that count as this item (e.g. tabs of one merged section). */
  alsoActiveOn?: string[];
};
export type NavGroup = { name: string; children: NavNode[] };
export type NavNode = NavLink | NavGroup;
export type NavSection = (NavLink | NavGroup) & { icon: React.ReactNode };

export const isGroup = (node: NavNode): node is NavGroup => "children" in node;

/** Pages that the single "ანალიტიკა" item covers; they share a tab bar. */
export const analyticsTabs: NavLink[] = [
  { name: "მიმოხილვა", path: "/analytics" },
  { name: "შესვლის ანალიტიკა", path: "/engagement-analytics" },
  { name: "კატეგორიებზე დაჭერები", path: "/category-clicks" },
  { name: "დაშლილების მოვლენები", path: "/dismantler-events" },
];

export const navigation: NavSection[] = [
  { icon: <GridIcon />, name: "მთავარი", path: "/" },
  {
    icon: <PieChartIcon />,
    name: "ანალიტიკა",
    path: "/analytics",
    alsoActiveOn: analyticsTabs.map((tab) => tab.path),
  },
  { icon: <GridIcon />, name: "კატეგორიების ანალიტიკა", path: "/marketplace-analytics" },
  {
    icon: <UserCircleIcon />,
    name: "მომხმარებლები",
    children: [
      { name: "მომხმარებლები", path: "/users" },
      { name: "ყველაზე აქტიურები", path: "/active-users" },
      { name: "შესვლის ისტორია", path: "/login-history" },
      { name: "დღევანდელი შესვლები", path: "/today-logins" },
      { name: "მომხმარებლის მოვლენები", path: "/user-events" },
      { name: "მომხმარებლის შეფასებები", path: "/reviews" },
      { name: "საპორტის ჩათი", path: "/support-chat" },
    ],
  },
  {
    icon: <DollarLineIcon />,
    name: "ფინანსები",
    children: [
      { name: "საბსქრიფშენები", path: "/subscriptions" },
      { name: "გადახდები", path: "/payments" },
    ],
  },
  {
    icon: <BoxCubeIcon />,
    name: "პარტნიორები",
    children: [
      { name: "სერვისები", path: "/services" },
      { name: "ავტო სერვისები", path: "/auto-services" },
      { name: "მექანიკოსები", path: "/mechanics" },
      { name: "ევაკუატორები", path: "/evacuators" },
      { name: "ავტოსამრეცხაოები", path: "/carwashes" },
      { name: "მაღაზიები", path: "/stores" },
      { name: "ნაწილები", path: "/parts" },
      { name: "დაშლილები", path: "/dismantlers" },
      { name: "დითეილინგი", path: "/detailing" },
      { name: "ინტერიერი", path: "/interior" },
    ],
  },
  {
    icon: <BoxIconLine />,
    name: "პროდუქტები და სერვისები",
    children: [
      { name: "OBD შეკვეთები", path: "/obd-orders" },
      { name: "მაღაზიის შეკვეთები", path: "/shop-orders" },
      { name: "EV პრომო კოდები", path: "/ev-promo-codes" },
      {
        name: "მოთხოვნები",
        children: [
          { name: "საწვავი", path: "/leads?tab=exclusive" },
          { name: "OBD მოთხოვნა", path: "/obd-orders?status=pending_payment" },
          { name: "მაღაზიის შეკვეთა", path: "/shop-orders?status=new" },
          { name: "დაზღვევის მოთხოვნა", path: "/leads?tab=insurance" },
          { name: "განვადების მოთხოვნა", path: "/financing-leads" },
        ],
      },
    ],
  },
  {
    icon: <FolderIcon />,
    name: "მანქანები",
    children: [
      { name: "მომხმარებლის მანქანები", path: "/cars" },
      { name: "ჯარიმები", path: "/fines" },
      { name: "ავტოპარკები", path: "/fleets" },
      { name: "გაქირავება", path: "/car-rentals" },
      { name: "ბრენდები და მოდელები", path: "/car-brands" },
    ],
  },
  {
    icon: <PageIcon />,
    name: "აპის შიგთავსი",
    children: [
      { name: "მთავარი გვერდის აწყობა", path: "/home-builder" },
      { name: "შეთავაზებები", path: "/offers" },
      {
        name: "კონტენტი",
        children: [
          { name: "სტორიები", path: "/stories" },
          { name: "სიახლეები", path: "/news-feed" },
          { name: "პოსტები", path: "/posts" },
          { name: "კატეგორიები", path: "/categories" },
          { name: "კომუნიტი & კლუბები", path: "/community-clubs" },
        ],
      },
      {
        name: "რუკა",
        children: [
          { name: "რადარები", path: "/radars" },
          { name: "EV დამუხტვა", path: "/ev-charging" },
        ],
      },
    ],
  },
  {
    icon: <PaperPlaneIcon />,
    name: "მარკეტინგი",
    children: [
      { name: "SMS მარკეტინგი", path: "/sms-marketing" },
      { name: "PUSH NOTIFICATIONS", path: "/push-notifications" },
      { name: "MOBILE SCREENS", path: "/mobile-screens" },
    ],
  },
  {
    icon: <ChatIcon />,
    name: "ოპერაციები",
    children: [
      { name: "ბაგები", path: "/bugs" },
      { name: "ჯანმრთელობა", path: "/health" },
    ],
  },
];

function links(nodes: NavNode[]): NavLink[] {
  return nodes.flatMap((node) => (isGroup(node) ? links(node.children) : [node]));
}

/** Every link in the menu, used to pick the one item that is active. */
export const allLinks = links(navigation);

function split(path: string) {
  const [pathname, query = ""] = path.split("?");
  return { pathname, params: new URLSearchParams(query) };
}

/**
 * The path of the single menu link that matches the current page: same path
 * with the most matching query values first, then the closest parent path
 * (so /stores/123 keeps "მაღაზიები" selected).
 */
export function activeLinkPath(pathname: string, search: URLSearchParams): string | null {
  let best: { path: string; score: number } | null = null;
  for (const link of allLinks) {
    for (const candidate of [link.path, ...(link.alsoActiveOn ?? [])]) {
      const target = split(candidate);
      const queryMatches = [...target.params].every(([key, value]) => search.get(key) === value);
      if (!queryMatches) continue;
      let score = -1;
      if (target.pathname === pathname) score = 10_000 + target.params.size;
      else if (target.pathname !== "/" && pathname.startsWith(`${target.pathname}/`)) score = target.pathname.length;
      if (score > (best?.score ?? -1)) best = { path: link.path, score };
    }
  }
  return best?.path ?? null;
}

export function containsPath(node: NavNode, path: string | null): boolean {
  if (!path) return false;
  return isGroup(node) ? node.children.some((child) => containsPath(child, path)) : node.path === path;
}
