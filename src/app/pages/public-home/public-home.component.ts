import { Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { ProductoCarta, crearProductoCarta } from '../../models/coffeestation.models';
import { productImageForCategory, useProductImageFallback } from '../../shared/product-image.util';

@Component({
  selector: 'app-public-home',
  imports: [MatButtonModule, MatProgressSpinnerModule, RouterLink],
  templateUrl: './public-home.component.html',
  styleUrl: './public-home.component.css',
})
export class PublicHomeComponent implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  private readonly router = inject(Router);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly products = signal<ProductoCarta[]>([]);

  ngOnInit() {
    this.loading.set(true);
    void this.api.listProducts({ size: 3, sort: 'nombre,asc' }).then((products) => {
      this.products.set(products.map((product) => crearProductoCarta(product, true)));
    }).catch((error: unknown) => {
      this.error.set(error instanceof Error ? error.message : 'No se pudo cargar la carta.');
    }).finally(() => this.loading.set(false));
  }

  login() { void this.router.navigateByUrl('/login'); }
  menu() { void this.router.navigateByUrl('/carta'); }
  imageForCategory(category: string) { return productImageForCategory(category); }
  useFallbackImage(event: Event) { useProductImageFallback(event); }
}
