import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { AuthSessionService } from '../../auth-session.service';
import { ApiProductRanking } from '../../models/coffeestation.models';

@Component({
  selector: 'app-admin',
  imports: [MatButtonModule],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.css',
})
export class AdminComponent implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);
  readonly ranking = signal<ApiProductRanking[]>([]);
  readonly orderCount = signal(0);
  readonly dailySales = signal(0);
  readonly ordersToday = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');

  ngOnInit() { void this.load(); }
  async load() {
    this.loading.set(true);
    this.error.set('');
    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    try {
      const [sales, ranking, orders] = await Promise.all([this.api.dailySales(date), this.api.productRanking(date, date), this.api.listOrders()]);
      this.orderCount.set(orders.filter((order) => !['entregado', 'cancelado'].includes(order.estado)).length);
      this.dailySales.set(sales.total);
      this.ordersToday.set(sales.numPedidos);
      this.ranking.set(ranking);
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudieron cargar los datos.'); }
    finally { this.loading.set(false); }
  }
  menu() { void this.router.navigateByUrl('/carta'); }
  orders() { void this.router.navigateByUrl('/pedidos'); }
  reports() { void this.router.navigateByUrl('/informes'); }
  logout() { this.session.clear(); void this.router.navigateByUrl('/inicio'); }
}
