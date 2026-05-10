# CyberAw3h Frontend Structure

The frontend is organized around route ownership. `App.tsx` should remain the routing and session controller, while page content lives in route-specific folders.

## Current Structure

```text
frontend/src/pages/
  App.tsx
  types.ts
  routeUtils.ts

  public/
    PublicLanding.tsx
    LoginPage.tsx

  app/
    UserRoute.tsx
    UserDashboard.tsx
    TrainingPage.tsx
    GameLandingPage.tsx
    SimulationsPage.tsx
    ProfilePage.tsx
    FaqFeedbackPage.tsx
    UserSettingsPage.tsx

  admin/
    AdminRoute.tsx

  platform/
    PlatformRoute.tsx

  shared/
    RoleShell.tsx
    PageHeader.tsx
    MetricCard.tsx
    PlaceholderView.tsx
```

## Ownership Rules

- `App.tsx` handles session state, route-area selection, protected route enforcement, and data loading shared by existing admin views.
- `public/` contains pages visible before authentication.
- `app/` contains normal user pages for students, lecturers, staff, management, and other institutional members.
- `admin/` contains tenant admin pages and routes.
- `platform/` contains CyberAw3h platform-owner pages and routes.
- `shared/` contains route-neutral layout and display components.
- `routeUtils.ts` contains routing and presentation helpers such as route-area detection and institutional category formatting.
- `types.ts` contains shared route/page types.

## Direction

As pages become more complex, split large route files into smaller components inside their route folder. For example, `admin/AdminRoute.tsx` can later become:

```text
admin/
  AdminRoute.tsx
  AdminAnalyticsPage.tsx
  UsersPage.tsx
  DepartmentsPage.tsx
  CyberModStorePage.tsx
  CampaignsPage.tsx
  ReportsPage.tsx
  TenantSettingsPage.tsx
```

The same pattern should be used for game, CyberModStore, reports, and settings workflows.
