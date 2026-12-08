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
  selector: 'app-orders',
  imports: [MatButtonModule, MatCardModule],
  templateUrl: './orders.component.html',
  styleUrl: './orders.component.css',
})
export class OrdersComponent implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly session = inject(AuthSessionService);
  readonly orders = signal<ApiOrder[]>([]);
  readonly tab = signal<'active' | 'history' | 'cancelled'>('active');
  readonly error = signal('');
  readonly success = signal('');
  readonly detail = signal<ApiOrder | null>(null);
  readonly detailOrderId = signal<number | null>(null);
  readonly detailLoading = signal(false);
  readonly detailError = signal('');
  readonly loading = signal(false);
  private readonly clientNames = signal<Record<number, string>>({});

  ngOnInit() {
    timer(0, 15_000).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => void this.load(true));
  }

  get columns() {
    return this.tab() === 'history' ? ['entregado'] : this.tab() === 'cancelled' ? ['cancelado'] : ['pendiente', 'en_preparacion', 'listo'];
  }

  async load(silent = false) {
    if (!silent || !this.orders().length) this.loading.set(true);
    this.error.set('');
    try {
      const orders = await this.api.listOrders();
      this.orders.set(orders);
      orders.forEach(order => {
        if (order.clienteId && !this.clientNames()[order.clienteId]) {
          void this.loadClientName(order.clienteId);
        }
      });
    }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudieron cargar los pedidos.'); }
    finally { this.loading.set(false); }
  }

  async changeState(order: ApiOrder, state: 'en_preparacion' | 'cancelado' | 'listo' | 'entregado') {
    this.error.set('');
    this.success.set('');
    try { await this.api.changeOrderState(order.id, state); this.success.set(`Pedido #${order.numeroTurno} actualizado.`); await this.load(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo actualizar el pedido.'); }
  }

  toggleDetail(order: ApiOrder) {
    if (this.detailOrderId() === order.id) {
      this.closeDetail();
      return;
    }

    this.detailOrderId.set(order.id);
    this.detail.set(null);
    this.detailLoading.set(true);
    this.detailError.set('');
    void this.loadDetail(order);
  }

  private async loadDetail(order: ApiOrder) {
    try {
      const details = await this.api.getOrder(order.id);
      if (this.detailOrderId() !== order.id) return;
      const hydratedLineas = await Promise.all((details.lineas ?? order.lineas ?? []).map(async (line) => {
        if (line.alergenos?.length) return line;
        try {
          const product = await this.api.getProduct(line.productoId);
          return { ...line, alergenos: product.alergenos };
        } catch {
          return line;
        }
      }));
      this.detail.set({
        ...order,
        ...details,
        lineas: hydratedLineas,
      });
    } catch (error) {
      if (this.detailOrderId() === order.id) {
        this.detailError.set(error instanceof Error ? error.message : 'No se pudo cargar el detalle.');
      }
    } finally {
      if (this.detailOrderId() === order.id) this.detailLoading.set(false);
    }
  }
  closeDetail() {
    this.detail.set(null);
    this.detailOrderId.set(null);
    this.detailError.set('');
    this.detailLoading.set(false);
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
  menu() { void this.router.navigateByUrl('/carta'); }
  home() { void this.router.navigateByUrl(this.session.role() === 'ADMIN' ? '/administracion' : '/barista'); }
  label(state: string) { return ({ pendiente: 'PENDIENTE', en_preparacion: 'EN PREPARACIÓN', listo: 'LISTO PARA RECOGER', entregado: 'ENTREGADO', cancelado: 'CANCELADO' } as Record<string, string>)[state] ?? state.toUpperCase(); }

  ordersByStatus(status: string) {
    return this.orders().filter(o => o.estado.toLowerCase() === status.toLowerCase());
  }

  countByStatus(status: string) {
    return this.orders().filter(o => o.estado.toLowerCase() === status.toLowerCase()).length;
  }

  countActive() {
    return this.orders().filter(o => {
      const s = o.estado.toLowerCase();
      return s === 'pendiente' || s === 'en_preparacion' || s === 'listo';
    }).length;
  }
}
