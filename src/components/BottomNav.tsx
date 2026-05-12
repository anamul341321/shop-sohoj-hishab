import { Link, useLocation } from "@tanstack/react-router";
import { LayoutDashboard, Package, ScanLine, Smartphone, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; highlight?: boolean };
const items: NavItem[] = [
  { to: "/dashboard", label: "Hisab", icon: LayoutDashboard },
  { to: "/products", label: "Product", icon: Package },
  { to: "/scan", label: "Scan", icon: ScanLine, highlight: true },
  { to: "/banking", label: "Banking", icon: Smartphone },
  { to: "/cash", label: "Cash", icon: Wallet },
];

export function BottomNav() {
  const loc = useLocation();
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur border-t border-border">
      <div className="mx-auto max-w-md grid grid-cols-5 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {items.map((it) => {
          const active = loc.pathname.startsWith(it.to);
          const Icon = it.icon;
          if (it.highlight) {
            return (
              <Link key={it.to} to={it.to as any} className="flex flex-col items-center justify-center -mt-6">
                <span className={cn(
                  "h-14 w-14 rounded-full bg-gradient-primary shadow-glow flex items-center justify-center transition-transform",
                  active && "scale-110"
                )}>
                  <Icon className="h-6 w-6 text-primary-foreground" />
                </span>
                <span className="mt-1 text-[10px] font-medium text-muted-foreground">{it.label}</span>
              </Link>
            );
          }
          return (
            <Link key={it.to} to={it.to as any} className={cn(
              "flex flex-col items-center justify-center py-1 gap-1 text-[11px] font-medium transition-colors",
              active ? "text-primary" : "text-muted-foreground"
            )}>
              <Icon className={cn("h-5 w-5", active && "stroke-[2.5]")} />
              {it.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
