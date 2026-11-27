import { useState, useEffect, useRef, type ReactNode } from "react";
import { getAccountRank } from "@/lib/constants";
import { Archive, Bell, BriefcaseBusiness, Crown, HandHeart, Heart, LayoutDashboard, LogOut, Menu, MessageSquare, Package, PackageCheck, Settings, ShieldCheck, ShoppingBag, UserRound, X } from "lucide-react";
import { Link, useRoute } from "@/lib/router";
import { useAuth } from "@/lib/session";
import { api } from "@/lib/api";
import { ROLE_LABEL, ROLE_RANK, PLATFORM_NAME, PLATFORM_TAGLINE } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { MemberAvatar, TierBadge, PjLogo } from "@/components/common";
import { Separator } from "@/components/ui/separator";
import { useTranslation } from "@/lib/i18n-context";
import { ProfileSettingsDialog } from "@/components/profile-settings-dialog";
import type { NotificationItem } from "@/lib/types";
import { subscribeToNotificationRefresh } from "@/lib/notification-events";

const NAV = [
  { to: "/", labelKey: "nav.home" as const, exact: true },
  { to: "/jelajah", labelKey: "nav.explore" as const },
  { to: "/program", labelKey: "nav.programs" as const },
  { to: "/event", labelKey: "nav.events" as const },
  { to: "/kompetisi-esport", labelKey: "nav.esport" as const },
  { to: "/galang-dana", labelKey: "nav.fundraising" as const },
  { to: "/marketplace", labelKey: "nav.marketplace" as const },
  { to: "/lowongan", labelKey: "nav.jobs" as const },
];

function NavLinks({ onNavigate, memberOnly }: { onNavigate?: () => void; memberOnly: boolean }) {
  const { path } = useRoute();
  const { t } = useTranslation();
  const clean = path.split("?")[0];
  const items = NAV;
  return (
    <>
      {items.map((item) => {
        const active = item.exact ? clean === item.to : clean.startsWith(item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full px-2.5 py-1.5 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {t(item.labelKey)}
          </Link>
        );
      })}
    </>
  );
}

function NotificationBell() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const res = await api<{ items: NotificationItem[]; unreadCount: number }>("notifications.list");
      if (active && res) {
        setItems(res.items);
        setUnread(res.unreadCount);
      }
    };
    void load();
    const unsubscribeRefresh = subscribeToNotificationRefresh(() => { void load(); });
    const interval = setInterval(load, 30000);
    return () => {
      active = false;
      clearInterval(interval);
      unsubscribeRefresh();
    };
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const markAllRead = async () => {
    await api("notifications.markRead", { all: true });
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnread(0);
  };

  const markOneRead = async (id: string) => {
    await api("notifications.markRead", { id });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnread((prev) => Math.max(0, prev - 1));
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="relative inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        aria-label={t("nav.notifications")}
      >
        <Bell className="size-4" aria-hidden />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-background/60 backdrop-blur-xs sm:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-x-4 top-20 z-50 mx-auto max-w-sm rounded-2xl border border-border bg-card shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 sm:max-w-none sm:rounded-xl sm:shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <span className="text-sm font-semibold">{t("nav.notifications")}</span>
              <div className="flex items-center gap-2">
                {unread > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    className="text-xs text-primary hover:underline"
                  >
                    {t("nav.markAllRead")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground sm:hidden"
                  aria-label="Tutup notifikasi"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
            <div className="max-h-[65vh] overflow-y-auto sm:max-h-80">
              {items.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                  {t("nav.noNotifications")}
                </div>
              ) : (
                items.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (!n.read) void markOneRead(n.id);
                      if (n.link) {
                        window.location.hash = n.link.replace(/^#/, "");
                        setOpen(false);
                      }
                    }}
                    className={cn(
                      "flex w-full items-start gap-3 border-b border-border/50 px-4 py-3 text-left transition-colors hover:bg-secondary/50",
                      !n.read && "bg-primary/5",
                    )}
                  >
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                      {n.type === "follow" && <UserRound className="size-3.5" aria-hidden />}
                      {n.type === "message" && <HandHeart className="size-3.5" aria-hidden />}
                      {n.type === "donation" && <Crown className="size-3.5" aria-hidden />}
                      {n.type === "verification" && <ShieldCheck className="size-3.5" aria-hidden />}
                      {n.type === "marketplace_low_stock" && <Package className="size-3.5 text-amber-600" aria-hidden />}
                      {(n.type === "job_application" || n.type === "job_application_status" || n.type === "job_interview") && <BriefcaseBusiness className="size-3.5" aria-hidden />}
                      {(n.type === "marketplace_order" || n.type === "marketplace_order_update") && <ShoppingBag className="size-3.5" aria-hidden />}
                      {n.type === "media_like" && <Heart className="size-3.5" aria-hidden />}
                      {n.type === "media_comment" && <MessageSquare className="size-3.5" aria-hidden />}
                      {n.type === "listing_updated" && <PackageCheck className="size-3.5" aria-hidden />}
                      {n.type === "listing_archived" && <Archive className="size-3.5" aria-hidden />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm">
                        {n.actorName && <span className="font-semibold">{n.actorName} </span>}
                        <span className="text-muted-foreground">{n.message}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {new Date(n.createdAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                    {!n.read && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" />}
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { account, profile, logout, ready } = useAuth();
  const { path } = useRoute();
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const rank = getAccountRank(account);
  const member = rank >= 2;
  const dashboardActive = path.split("?")[0] === "/dasbor" || path.split("?")[0] === "/dashboard";

  function openProfileDialog() {
    setMenuOpen(false);
    window.setTimeout(() => setProfileDialogOpen(true), 0);
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden pb-20 sm:pb-0">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="texture-grain absolute inset-0" />
        <div className="animate-drift absolute -top-40 -left-32 size-[30rem] rounded-full bg-chart-3/10 blur-3xl" />
        <div className="absolute top-1/4 -right-40 size-[34rem] rounded-full bg-chart-1/10 blur-3xl" />
        <div className="absolute -bottom-40 left-1/4 size-[30rem] rounded-full bg-chart-2/10 blur-3xl" />
      </div>

      <header className="glass sticky top-0 z-40 border-b border-border/60">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2 transition-transform duration-200 hover:scale-[1.02]">
            <span className="neu-round flex size-8 shrink-0 items-center justify-center bg-primary text-primary-foreground sm:size-9 sm:rounded-xl">
              <PjLogo size={24} />
            </span>
            <span className="leading-tight">
              <span className="block font-display text-base font-semibold text-foreground sm:text-lg">{PLATFORM_NAME}</span>
              <span className="hidden text-[10px] text-muted-foreground lg:block">Komunitas & ruang tumbuh</span>
            </span>
          </Link>

          <nav className="ml-3 hidden flex-1 items-center gap-1 md:flex" aria-label="Navigasi utama">
            <NavLinks memberOnly={member} />
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            {!ready ? (
              <div className="h-9 w-24 animate-pulse rounded-full bg-secondary" aria-hidden />
            ) : account ? (
              <>
                {account.role === "admin" ? (
                  <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
                    <Link to="/admin">
                      <ShieldCheck className="size-3.5" aria-hidden />
                      {t("nav.admin")}
                    </Link>
                  </Button>
                ) : null}
                <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                  <Link to="/dasbor">
                    <LayoutDashboard className="size-3.5" aria-hidden />
                    {t("nav.dashboard")}
                  </Link>
                </Button>
                {rank >= 2 ? <NotificationBell /> : null}
                <Link
                  to="/feed"
                  onClick={() => {
                    sessionStorage.setItem("feed-compose", "1");
                    window.dispatchEvent(new Event("feed:compose"));
                  }}
                  className="flex items-center gap-1.5 rounded-full border border-border bg-card py-0.5 pr-2 pl-0.5 transition-colors hover:bg-secondary sm:gap-2 sm:py-1 sm:pr-3 sm:pl-1"
                  title="Posting gambar/foto/video"
                >
                  <MemberAvatar
                    name={profile?.nickname ?? account.displayName ?? "Anggota"}
                    tier={profile?.tier}
                    photoData={profile?.photoData}
                    size={28}
                  />
                  <span className="hidden max-w-24 truncate text-xs font-medium sm:block lg:max-w-32">
                    {profile?.nickname ?? account.displayName ?? ROLE_LABEL[account.role]}
                  </span>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("auth.logout")}
                  onClick={() => void logout()}
                  className="hidden sm:inline-flex"
                >
                  <LogOut className="size-4" aria-hidden />
                </Button>
                <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                  <SheetTrigger asChild>
                    <Button variant="outline" size="icon" className="md:hidden" aria-label={t("nav.menu")}>
                      <Menu className="size-4" aria-hidden />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" className="w-[min(18rem,calc(100vw-2rem))] max-h-[100dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
                    <SheetHeader>
                      <SheetTitle className="font-display">{t("nav.menu")}</SheetTitle>
                    </SheetHeader>
                    <div className="flex flex-col gap-1 px-4">
                      <NavLinks memberOnly={member} onNavigate={() => setMenuOpen(false)} />
                      <Separator className="my-3" />
                      <Link
                        to="/dasbor"
                        onClick={() => setMenuOpen(false)}
                        aria-current={dashboardActive ? "page" : undefined}
                        className={cn(
                          "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                          dashboardActive
                            ? "bg-primary/10 text-primary"
                            : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                        )}
                      >
                        {t("nav.dashboard")}
                      </Link>
                      <button
                        type="button"
                        onClick={openProfileDialog}
                        className="flex items-center gap-2 rounded-full px-3.5 py-1.5 text-left text-sm font-medium text-muted-foreground hover:bg-secondary"
                      >
                        <Settings className="size-4" aria-hidden />
                        Pengaturan Profil &amp; Akun
                      </button>
                      {account.role === "admin" ? (
                        <Link
                          to="/admin"
                          onClick={() => setMenuOpen(false)}
                          className="rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground hover:bg-secondary"
                        >
                          {t("nav.admin")}
                        </Link>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void logout();
                        }}
                        className="rounded-full px-3.5 py-1.5 text-left text-sm font-medium text-destructive hover:bg-destructive/10"
                      >
                        {t("auth.logout")}
                      </button>
                    </div>
                  </SheetContent>
                </Sheet>
                <ProfileSettingsDialog
                  trigger={null}
                  open={profileDialogOpen}
                  onOpenChange={setProfileDialogOpen}
                />
              </>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/masuk">
                    <UserRound className="size-3.5" aria-hidden />
                    {t("auth.login")}
                  </Link>
                </Button>
                <Button asChild size="sm" className="hidden sm:inline-flex">
                  <Link to="/daftar">
                    <Crown className="size-3.5" aria-hidden />
                    {t("auth.register")}
                  </Link>
                </Button>
                <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                  <SheetTrigger asChild>
                    <Button variant="outline" size="icon" className="md:hidden" aria-label={t("nav.menu")}>
                      <Menu className="size-4" aria-hidden />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" className="w-[min(18rem,calc(100vw-2rem))] max-h-[100dvh] overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
                    <SheetHeader>
                      <SheetTitle className="font-display">{t("nav.menu")}</SheetTitle>
                    </SheetHeader>
                    <div className="flex flex-col gap-1 px-4">
                      <NavLinks memberOnly={false} onNavigate={() => setMenuOpen(false)} />
                      <Separator className="my-3" />
                      <Link
                        to="/masuk"
                        onClick={() => setMenuOpen(false)}
                        className="rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground hover:bg-secondary"
                      >
                        {t("auth.login")}
                      </Link>
                      <Link
                        to="/daftar"
                        onClick={() => setMenuOpen(false)}
                        className="rounded-full px-3.5 py-1.5 text-sm font-medium text-primary"
                      >
                        {t("auth.register")}
                      </Link>
                    </div>
                  </SheetContent>
                </Sheet>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 min-w-0 overflow-x-hidden">{children}</main>

      {!account && (
        <footer className="relative mt-16 overflow-hidden border-t border-border">
          <div aria-hidden className="absolute inset-0">
            <img
              src="/images/hero-community.webp"
              alt=""
              className="h-full w-full object-cover object-[center_32%] opacity-[0.16]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-background via-background/80 to-background/70" />
          </div>
          <div className="relative mx-auto grid w-full max-w-6xl gap-6 px-3 py-8 sm:gap-8 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
            <div className="space-y-3">
              <p className="font-display text-lg font-semibold text-foreground">{PLATFORM_NAME}</p>
              <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{PLATFORM_TAGLINE}</p>
              <div className="flex flex-wrap gap-2">
                <TierBadge tier="high_society" size="sm" />
                <TierBadge tier="sosialita" size="sm" />
                <TierBadge tier="wonder_woman" size="sm" />
              </div>
            </div>
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-foreground">{t("footer.explore")}</p>
              <ul className="space-y-1.5 text-muted-foreground">
                <li>
                  <Link to="/jelajah" className="hover:text-foreground">
                    {t("footer.memberProfiles")}
                  </Link>
                </li>
                <li>
                  <Link to="/program" className="hover:text-foreground">
                    {t("footer.academy")}
                  </Link>
                </li>
                <li>
                  <Link to="/event" className="hover:text-foreground">
                    {t("footer.communityEvents")}
                  </Link>
                </li>
                <li>
                  <Link to="/marketplace" className="hover:text-foreground">
                    {t("nav.marketplace")}
                  </Link>
                </li>
              </ul>
            </div>
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-foreground">{t("footer.forMembers")}</p>
              <ul className="space-y-1.5 text-muted-foreground">
                <li>
                  <Link to="/daftar" className="hover:text-foreground">
                    {t("footer.registerMember")}
                  </Link>
                </li>
                <li>
                  <Link to="/dasbor" className="hover:text-foreground">
                    {t("footer.memberDashboard")}
                  </Link>
                </li>
                <li>
                  <Link to="/masuk" className="hover:text-foreground">
                    {t("footer.login")}
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="relative border-t border-border/70 py-4 text-center text-xs text-muted-foreground">
            {PLATFORM_NAME} — dibangun bersama untuk saling menguatkan.
          </div>
        </footer>
      )}
    </div>
  );
}
