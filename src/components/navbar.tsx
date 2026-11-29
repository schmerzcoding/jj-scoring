import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BrandLogo } from "@/components/brand-logo";
import {
  NavbarMobileMenu,
  type MobileNavItem,
} from "@/components/navbar-mobile-menu";
import {
  isWaddleCupPromoVisible,
  waddleCupLandingPath,
  waddleCupRankingPath,
} from "@/lib/waddle-cup";
import { WaddleCupNavMenu } from "@/components/waddle-cup/waddle-cup-nav-menu";
import { ButtonLink } from "@/components/ui/button";
import { NavbarShell } from "@/components/navbar-shell";
import { hasAdminPanelAccess } from "@/lib/admin-access";
import { skipsDancerProfile } from "@/lib/auth";
import { UserMenu, type UserMenuItem } from "./user-menu";

export async function Navbar() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profile = null;
  if (user) {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();
    profile = data;
  }

  const displayName = profile?.full_name ?? user?.email ?? "User";
  const waddleCupHref = isWaddleCupPromoVisible() ? waddleCupLandingPath() : null;
  const waddleCupRankingHref = isWaddleCupPromoVisible()
    ? waddleCupRankingPath()
    : null;

  const userMenuItems: UserMenuItem[] = [];

  if (profile && !skipsDancerProfile(profile.role)) {
    userMenuItems.push({
      href: profile.profile_completed ? "/profile" : "/profile/setup",
      label: profile.profile_completed ? "Profile" : "Complete profile",
    });
  }

  userMenuItems.push({
    label: "Log out",
    danger: true,
  });

  const navLinkClass =
    "text-sm font-medium text-white/85 transition-colors hover:text-white";
  const waddleCupNavClass =
    "text-sm font-medium text-[color-mix(in_srgb,#ffffff_88%,#b56af0_12%)] transition-colors hover:text-white";

  const mobileNavItems: MobileNavItem[] = [];

  if (waddleCupHref && waddleCupRankingHref) {
    mobileNavItems.push(
      { kind: "heading", label: "The Waddle Cup" },
      { kind: "link", href: waddleCupHref, label: "Format" },
      { kind: "link", href: waddleCupRankingHref, label: "2026 Ranking" }
    );
  }

  mobileNavItems.push({ kind: "link", href: "/competitions", label: "Events" });

  if (user && hasAdminPanelAccess(profile?.role)) {
    mobileNavItems.push(
      { kind: "link", href: "/admin", label: "Admin" },
      { kind: "link", href: "/admin/sales", label: "Sales" },
      { kind: "link", href: "/admin/passes", label: "Issue passes" }
    );
  }

  if (user && profile?.role === "judge") {
    mobileNavItems.push({ kind: "link", href: "/judge", label: "Judge Panel" });
  }

  if (user && profile?.role === "organizer") {
    mobileNavItems.push(
      { kind: "link", href: "/organizer", label: "Organizer" },
      { kind: "link", href: "/organizer/sales", label: "Sales" }
    );
  }

  if (user && profile?.role === "assistant") {
    mobileNavItems.push({ kind: "link", href: "/assistant", label: "Reception" });
  }

  if (user) {
    if (profile && !skipsDancerProfile(profile.role)) {
      mobileNavItems.push({
        kind: "link",
        href: profile.profile_completed ? "/profile" : "/profile/setup",
        label: profile.profile_completed ? "Profile" : "Complete profile",
      });
    }
    mobileNavItems.push({ kind: "logout", label: "Log out" });
  } else {
    mobileNavItems.push(
      { kind: "link", href: "/login", label: "Log in" },
      { kind: "link", href: "/signup", label: "Sign up", highlight: true }
    );
  }

  return (
    <NavbarShell>
      <div className="flex h-12 items-center overflow-visible sm:h-[4.75rem] md:h-20 lg:h-[5rem]">
        <Link
          href="/"
          aria-label="Waddle Social home"
          className="flex min-w-0 flex-1 items-center pl-3 transition-opacity hover:opacity-90 sm:flex-none sm:pl-4"
        >
          <BrandLogo />
        </Link>

        <nav className="ml-auto hidden items-center gap-6 overflow-visible pr-4 sm:flex sm:pr-6 lg:pr-8">
          {waddleCupHref && waddleCupRankingHref && (
            <WaddleCupNavMenu
              formatHref={waddleCupHref}
              rankingHref={waddleCupRankingHref}
              className={`${waddleCupNavClass} inline-flex items-center`}
            />
          )}
          <Link href="/competitions" className={navLinkClass}>
            Events
          </Link>

          {user && hasAdminPanelAccess(profile?.role) && (
            <>
              <Link href="/admin" className={navLinkClass}>
                Admin
              </Link>
              <Link href="/admin/sales" className={navLinkClass}>
                Sales
              </Link>
              <Link href="/admin/passes" className={navLinkClass}>
                Passes
              </Link>
            </>
          )}

          {user && profile?.role === "judge" && (
            <Link href="/judge" className={navLinkClass}>
              Judge Panel
            </Link>
          )}

          {user && profile?.role === "organizer" && (
            <>
              <Link href="/organizer" className={navLinkClass}>
                Organizer
              </Link>
              <Link href="/organizer/sales" className={navLinkClass}>
                Sales
              </Link>
            </>
          )}

          {user && profile?.role === "assistant" && (
            <Link href="/assistant" className={navLinkClass}>
              Reception
            </Link>
          )}

          {user ? (
            <UserMenu
              name={displayName}
              avatarUrl={profile?.avatar_url}
              items={userMenuItems}
            />
          ) : (
            <div className="flex items-center gap-3">
              <Link href="/login" className={navLinkClass}>
                Log in
              </Link>
              <ButtonLink href="/signup" size="md" className="shrink-0">
                Sign up
              </ButtonLink>
            </div>
          )}
        </nav>

        <div className="shrink-0 pr-3 sm:hidden">
          <NavbarMobileMenu items={mobileNavItems} />
        </div>
      </div>
    </NavbarShell>
  );
}
