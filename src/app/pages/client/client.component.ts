import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of, timer } from 'rxjs';
import { AuthSessionService } from '../../auth-session.service';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { ApiOrder, ApiProduct, crearProductoCarta, ProductoCarta } from '../../models/coffeestation.models';

@Component({
  selector: 'app-client',
  imports: [MatButtonModule],
  templateUrl: './client.component.html',
  styleUrl: './client.component.css',
})
export class ClientComponent implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly products = signal<ProductoCarta[]>([]);
  readonly orders = signal<ApiOrder[]>([]);
  readonly error = signal('');

  ngOnInit() {
    void this.loadProducts();
    timer(0, 15_000).pipe(takeUntilDestroyed(this.destroyRef), catchError(() => of(null))).subscribe(() => void this.loadOrders());
  }

  async loadProducts() {
    try {
      const products = await this.api.listProducts({ size: 3 });
      this.products.set(products.map((product) => crearProductoCarta(product, true)));
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo cargar la carta.'); }
  }

  async loadOrders() {
    try { this.orders.set(await this.api.listOrders()); } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudieron cargar tus pedidos.'); }
  }

  menu() { void this.router.navigateByUrl('/carta'); }
  logout() { this.session.clear(); void this.router.navigateByUrl('/inicio'); }
}
