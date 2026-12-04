import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap, timer } from 'rxjs';
import { AuthSessionService } from '../../auth-session.service';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { ApiOrder } from '../../models/coffeestation.models';

@Component({
  selector: 'app-client-orders',
  imports: [DatePipe, MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './client-orders.component.html',
  styleUrl: './client-orders.component.css',
})
export class ClientOrdersComponent implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  readonly session = inject(AuthSessionService);
  readonly orders = signal<ApiOrder[]>([]);
  readonly expandedOrderIds = signal<Set<number>>(new Set());
  readonly loading = signal(true);
  readonly error = signal('');

  ngOnInit() {
    timer(0, 15_000).pipe(
      switchMap(() => this.api.listOrders$().pipe(
        catchError((error: unknown) => {
          this.error.set(error instanceof Error ? error.message : 'No se pudieron cargar tus pedidos.');
          this.loading.set(false);
          return of(null);
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((page) => {
      if (!page) return;
      this.orders.set(page.content);
      this.error.set('');
      this.loading.set(false);
    });
  }

  total(order: ApiOrder): number {
    return order.lineas.reduce((sum, line) => sum + line.subtotal, 0);
  }

  stateLabel(state: string): string {
    const labels: Record<string, string> = {
      pendiente: 'Pendiente',
      en_preparacion: 'En preparación',
      listo: 'Listo para recoger',
      entregado: 'Entregado',
      cancelado: 'Cancelado',
    };
    return labels[state.toLowerCase()] ?? state;
  }

  stateClass(state: string): string {
    return `state-${state.toLowerCase()}`;
  }

  isExpanded(orderId: number): boolean {
    return this.expandedOrderIds().has(orderId);
  }

  toggleDetails(orderId: number): void {
    this.expandedOrderIds.update((expanded) => {
      const next = new Set(expanded);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  }

  backToClient() {
    void this.router.navigateByUrl('/cliente');
  }

  menu() {
    void this.router.navigateByUrl('/carta');
  }

  logout() {
    this.session.clear();
    void this.router.navigateByUrl('/inicio');
  }
}
