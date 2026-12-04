import { Routes } from '@angular/router';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthSessionService, AuthRole } from './auth-session.service';
import { PublicHomeComponent } from './pages/public-home/public-home.component';
import { AuthComponent } from './pages/auth/auth.component';
import { MenuComponent } from './pages/menu/menu.component';
import { OrdersComponent } from './pages/orders/orders.component';
import { ReportsComponent } from './pages/reports/reports.component';
import { ClientComponent } from './pages/client/client.component';
import { BaristaComponent } from './pages/barista/barista.component';
import { AdminComponent } from './pages/admin/admin.component';
import { ClientOrdersComponent } from './pages/client-orders/client-orders.component';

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
  { path: 'inicio', component: PublicHomeComponent },
  { path: 'login', component: AuthComponent },
  { path: 'carta', component: MenuComponent },
  {
    path: 'cliente',
    component: ClientComponent,
    canActivate: [roleGuard(['CLIENTE'])],
  },
  {
    path: 'mis-pedidos',
    component: ClientOrdersComponent,
    canActivate: [roleGuard(['CLIENTE'])],
  },
  {
    path: 'barista',
    component: BaristaComponent,
    canActivate: [roleGuard(['BARISTA'])],
  },
  {
    path: 'administracion',
    component: AdminComponent,
    canActivate: [roleGuard(['ADMIN'])],
  },
  {
    path: 'pedidos',
    component: OrdersComponent,
    canActivate: [roleGuard(['ADMIN', 'BARISTA'])],
  },
  {
    path: 'informes',
    component: ReportsComponent,
    canActivate: [roleGuard(['ADMIN'])],
  },
  { path: '**', redirectTo: 'inicio' },
];
