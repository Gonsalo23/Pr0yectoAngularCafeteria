import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { AuthSessionService } from '../../auth-session.service';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { crearProductoCarta, ProductoCarta } from '../../models/coffeestation.models';
import { productImageForCategory, useProductImageFallback } from '../../shared/product-image.util';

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
  readonly products = signal<ProductoCarta[]>([]);
  readonly error = signal('');

  ngOnInit() {
    void this.loadProducts();
  }

  async loadProducts() {
    try {
      const products = await this.api.listProducts({ size: 3 });
      this.products.set(products.map((product) => crearProductoCarta(product, true)));
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo cargar la carta.'); }
  }

  imageForCategory(category: string): string {
    return productImageForCategory(category);
  }

  useFallbackImage(event: Event) {
    useProductImageFallback(event);
  }

  menu() { void this.router.navigateByUrl('/carta'); }
  myOrders() { void this.router.navigateByUrl('/mis-pedidos'); }
  logout() { this.session.clear(); void this.router.navigateByUrl('/inicio'); }
}
