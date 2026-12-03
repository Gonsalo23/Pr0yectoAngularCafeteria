import { Routes } from '@angular/router';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthSessionService, AuthRole } from './auth-session.service';
import { ScreenRouteComponent } from './shared/screen-route.component';

const roleGuard = (roles: AuthRole[]): CanActivateFn => () => {
  const session = inject(AuthSessionService);
  const router = inject(Router);
  const role = session.role();
  return session.authenticated && role && roles.includes(role)
    ? true
    : router.parseUrl('/login');
};

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inicio' },
  { path: 'inicio', component: ScreenRouteComponent, data: { screen: 'public' } },
  { path: 'login', component: ScreenRouteComponent, data: { screen: 'auth' } },
  { path: 'carta', component: ScreenRouteComponent, data: { screen: 'pos' } },
  {
    path: 'cliente',
    component: ScreenRouteComponent,
    canActivate: [roleGuard(['CLIENTE'])],
    data: { screen: 'client' },
  },
  {
    path: 'barista',
    component: ScreenRouteComponent,
    canActivate: [roleGuard(['BARISTA'])],
    data: { screen: 'barista-home' },
  },
  {
    path: 'administracion',
    component: ScreenRouteComponent,
    canActivate: [roleGuard(['ADMIN'])],
    data: { screen: 'admin-home' },
  },
  {
    path: 'pedidos',
    component: ScreenRouteComponent,
    canActivate: [roleGuard(['ADMIN', 'BARISTA'])],
    data: { screen: 'orders' },
  },
  {
    path: 'informes',
    component: ScreenRouteComponent,
    canActivate: [roleGuard(['ADMIN'])],
    data: { screen: 'reports' },
  },
  { path: '**', redirectTo: 'inicio' },
];
