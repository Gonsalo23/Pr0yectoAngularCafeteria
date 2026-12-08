import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { timer } from 'rxjs';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { AuthSessionService } from '../../auth-session.service';
import { ApiOrder } from '../../models/coffeestation.models';

@Component({
  selector: 'app-barista',
  imports: [MatButtonModule, MatCardModule],
  templateUrl: './barista.component.html',
  styleUrl: './barista.component.css',
})
export class BaristaComponent implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly orders = signal<ApiOrder[]>([]);
  readonly error = signal('');
  readonly success = signal('');
  readonly loading = signal(false);
  readonly updatingOrderId = signal<number | null>(null);
  readonly expandedOrderId = signal<number | null>(null);
  private readonly clientNames = signal<Record<number, string>>({});

  ngOnInit() {
    void this.load();
    timer(15_000, 15_000).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => void this.load(this.orders().length > 0));
  }

  get activeOrders() {
    const stateOrder: Record<string, number> = { pendiente: 0, en_preparacion: 1, listo: 2 };
    return this.orders()
      .filter((order) => stateOrder[order.estado] !== undefined)
      .sort((a, b) => stateOrder[a.estado] - stateOrder[b.estado] || a.numeroTurno - b.numeroTurno);
  }

  async load(silent = false) {
    if (!silent) this.loading.set(true);
    this.error.set('');
    try {
      const orders = await this.api.listOrders();
      const detailErrors: string[] = [];
      const hydratedOrders = await Promise.all(orders.map(async (order) => {
        if (order.clienteId && !this.clientNames()[order.clienteId]) {
          void this.loadClientName(order.clienteId);
        }
        const hasNextState = ['pendiente', 'en_preparacion', 'listo'].includes(order.estado);
        if (hasNextState && order.lineas?.length) return order;

        try {
          const details = await this.api.getOrder(order.id);
          const hydratedLineas = await Promise.all((details.lineas ?? order.lineas ?? []).map(async (line) => {
            if (line.alergenos?.length) return line;
            try {
              const product = await this.api.getProduct(line.productoId);
              return { ...line, alergenos: product.alergenos };
            } catch {
              return line;
            }
          }));
          return {
            ...order,
            ...details,
            lineas: hydratedLineas,
          };
        } catch (error) {
          detailErrors.push(
            `Pedido #${order.numeroTurno}: ${error instanceof Error ? error.message : 'no se pudieron cargar sus detalles.'}`,
          );
          return { ...order, lineas: order.lineas ?? [] };
        }
      }));
      this.orders.set(hydratedOrders);
      if (detailErrors.length) {
        this.error.set(`No se pudieron cargar algunos pedidos. ${detailErrors.join(' ')}`);
      }
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo cargar la cola de pedidos.');
    } finally {
      this.loading.set(false);
    }
  }

  async advanceOrder(order: ApiOrder) {
    const nextState: Record<string, 'en_preparacion' | 'listo' | 'entregado'> = {
      pendiente: 'en_preparacion',
      en_preparacion: 'listo',
      listo: 'entregado',
    };
    const state = nextState[order.estado];
    if (!state || this.updatingOrderId() !== null) return;

    this.error.set('');
    this.success.set('');
    this.updatingOrderId.set(order.id);
    try {
      const updated = await this.api.changeOrderState(order.id, state);
      this.orders.update((orders) => orders.map((item) => item.id === updated.id ? updated : item));
      this.success.set(`Pedido #${updated.numeroTurno}: ${this.label(updated.estado).toLowerCase()}.`);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo actualizar el estado del pedido.');
    } finally {
      this.updatingOrderId.set(null);
    }
  }

  async cancelOrder(order: ApiOrder) {
    if (order.estado !== 'pendiente' || this.updatingOrderId() !== null) return;
    this.error.set('');
    this.success.set('');
    this.updatingOrderId.set(order.id);
    try {
      const updated = await this.api.changeOrderState(order.id, 'cancelado');
      this.orders.update((orders) => orders.map((item) => item.id === updated.id ? updated : item));
      this.success.set(`Pedido #${updated.numeroTurno} cancelado.`);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo cancelar el pedido.');
    } finally {
      this.updatingOrderId.set(null);
    }
  }

  label(state: string) {
    return ({
      pendiente: 'Pendiente',
      en_preparacion: 'En preparación',
      listo: 'Listo para recoger',
      entregado: 'Entregado',
      cancelado: 'Cancelado',
    } as Record<string, string>)[state] ?? state;
  }

  actionLabel(state: string) {
    return ({
      pendiente: 'En preparación',
      en_preparacion: 'Listo para recoger',
      listo: 'Entregado',
    } as Record<string, string>)[state] ?? 'Actualizar pedido';
  }

  async loadClientName(id: number) {
    if (this.clientNames()[id] && this.clientNames()[id] !== 'Cargando...') return;
    this.clientNames.update(names => ({ ...names, [id]: 'Cargando...' }));
    try {
      const user = await this.api.getUser(id);
      this.clientNames.update(names => ({ ...names, [id]: user.nombre }));
    } catch (error) {
      console.error(`[DEBUG_LOG] Error cargando nombre de cliente #${id}:`, error);
      this.clientNames.update(names => ({ ...names, [id]: `Cliente #${id} (Sin nombre)` }));
    }
  }

  clientDisplayName(clienteId: number | null): string {
    if (!clienteId) return 'Anónimo';
    return this.clientNames()[clienteId] ?? `Cargando...`;
  }

  orderTotal(order: ApiOrder) {
    if (order.total !== undefined && order.total !== null && order.total !== 0) return order.total;
    const subtotal = this.calculateSubtotal(order);
    const total = Math.max(0, subtotal - (order.descuento ?? 0));
    return Number.isNaN(total) ? 0 : total;
  }

  calculateSubtotal(order: ApiOrder): number {
    if (order.subtotal !== undefined && order.subtotal !== null && order.subtotal !== 0) return order.subtotal;
    return (order.lineas ?? []).reduce((sum, line) => sum + (line.subtotal ?? 0), 0);
  }

  calculateBase(order: ApiOrder): number {
    if (order.baseImponible !== undefined && order.baseImponible !== null && order.baseImponible !== 0) return order.baseImponible;
    return this.orderTotal(order) / 1.10;
  }

  calculateIVA(order: ApiOrder): number {
    if (order.iva !== undefined && order.iva !== null && order.iva !== 0) return order.iva;
    const total = this.orderTotal(order);
    return total - (total / 1.10);
  }

  orderDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
  }

  ordersUrl() { void this.router.navigateByUrl('/pedidos'); }
  menu() { void this.router.navigateByUrl('/carta'); }
  logout() { this.session.clear(); void this.router.navigateByUrl('/inicio'); }

  countByStatus(status: string) {
    return this.orders().filter(o => o.estado === status).length;
  }

  toggleExpanded(orderId: number) {
    this.expandedOrderId.update(id => id === orderId ? null : orderId);
  }
}
