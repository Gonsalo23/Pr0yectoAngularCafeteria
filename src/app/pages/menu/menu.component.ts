import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, switchMap, catchError, of } from 'rxjs';
import { CafeteriaApiService } from '../../cafeteria-api.service';
import { AuthSessionService } from '../../auth-session.service';
import { ApiAllergen, ApiCategory, ApiCouponValidation, ProductoCarta, crearProductoCarta } from '../../models/coffeestation.models';
import { productImageForCategory, useProductImageFallback } from '../../shared/product-image.util';

interface CartLine { product: ProductoCarta; quantity: number; }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function couponApiError(error: unknown): string {
  if (isRecord(error)) {
    const body = error['error'];
    if (isRecord(body)) {
      for (const key of ['detail', 'message', 'mensaje', 'title']) {
        const message = body[key];
        if (typeof message === 'string' && message.trim()) return message;
      }
      if (Array.isArray(body['errors'])) {
        const messages = body['errors'].filter((item): item is string => typeof item === 'string');
        if (messages.length) return messages.join(' ');
      }
    }
    const message = error['message'];
    if (typeof message === 'string' && message.trim()) return message;
  }
  if (error instanceof Error && error.message.trim()) return error.message;
  return 'No se pudo validar el cupón.';
}

function apiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const body = error.error;
    if (isRecord(body)) {
      for (const key of ['detail', 'message', 'mensaje', 'title']) {
        const message = body[key];
        if (typeof message === 'string' && message.trim()) return message;
      }
    }
    return `${fallback} (HTTP ${error.status}).`;
  }
  return error instanceof Error ? error.message : fallback;
}

@Component({
  selector: 'app-menu',
  imports: [FormsModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, MatProgressSpinnerModule, MatSelectModule],
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.css',
})
export class MenuComponent implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchRequests = new Subject<void>();
  readonly categories = signal<ApiCategory[]>([]);
  readonly allergens = signal<ApiAllergen[]>([]);
  readonly products = signal<ProductoCarta[]>([]);
  readonly cart = signal<CartLine[]>([]);
  readonly category = signal('Todos');
  readonly search = signal('');
  readonly maximumPrice = signal('');
  readonly availability = signal<'todos' | 'true' | 'false'>('todos');
  readonly page = signal(0);
  readonly pageSize = 12;
  readonly productTotal = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly couponError = signal('');
  readonly couponCode = signal('');
  readonly coupon = signal<ApiCouponValidation | null>(null);
  readonly updatingCategoryId = signal<number | null>(null);
  readonly allergenError = signal('');
  readonly allergensLoading = signal(false);
  readonly categoryError = signal('');
  readonly categoriesLoading = signal(false);
  readonly selectedProduct = signal<ProductoCarta | null>(null);
  readonly showProductModal = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly draft = signal({ name: '', description: '', price: '', categoryId: '', allergenIds: [] as number[] });

  ngOnInit() {
    this.searchRequests.pipe(
      debounceTime(250),
      switchMap(() => this.fetchProducts().pipe(
        catchError((error: unknown) => {
          this.error.set(error instanceof Error ? error.message : 'Error al buscar productos.');
          this.loading.set(false);
          return of(null);
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((page) => {
      if (!page) return;
      this.productTotal.set(page.totalElements);
      this.products.set(page.content.map((product) => {
        const categoryAvailable = this.categories().find((item) => item.nombre === product.categoriaNombre)?.disponibilidad ?? true;
        return crearProductoCarta(product, categoryAvailable);
      }));
      this.loading.set(false);
    });
    void this.load();
  }

  get subtotal() { return this.cart().reduce((sum, line) => sum + line.product.price * line.quantity, 0); }
  get discount() { return this.coupon()?.descuentoAplicado ?? 0; }
  get orderTotal() { return Math.max(0, this.subtotal - this.discount); }
  get categoryNames() { return ['Todos', ...this.categories().map((item) => item.nombre)]; }
  get hasNext() { return (this.page() + 1) * this.pageSize < this.productTotal(); }

  imageForCategory(category: string): string {
    return productImageForCategory(category);
  }

  useFallbackImage(event: Event) {
    useProductImageFallback(event);
  }

  async load() {
    this.loading.set(true);
    this.error.set('');
    this.allergenError.set('');
    this.allergensLoading.set(true);
    const [categoriesResult, allergensResult] = await Promise.allSettled([
      this.api.listCategories(),
      this.api.listAllergens(),
    ]);

    if (categoriesResult.status === 'fulfilled') {
      this.categories.set(categoriesResult.value);
    } else {
      this.error.set(categoriesResult.reason instanceof Error ? categoriesResult.reason.message : 'No se pudieron cargar las categorías.');
    }

    if (allergensResult.status === 'fulfilled') {
      this.allergens.set(allergensResult.value);
    } else {
      this.allergenError.set(allergensResult.reason instanceof Error ? allergensResult.reason.message : 'No se pudieron cargar los alérgenos.');
    }

    this.allergensLoading.set(false);
    this.searchProducts();
    this.loading.set(false);
  }

  async searchProducts() {
    this.loading.set(true);
    this.error.set('');
    this.searchRequests.next();
  }

  private fetchProducts() {
    const category = this.categories().find((item) => item.nombre === this.category());
    const price = Number(String(this.maximumPrice()).replace(',', '.'));
    return this.api.searchProducts({
      page: this.page(), size: this.pageSize, sort: 'nombre,asc',
      ...(category ? { categoriaId: category.id } : {}),
      ...(this.search().trim() ? { nombre: this.search().trim() } : {}),
      ...(this.maximumPrice() && Number.isFinite(price) && price >= 0 ? { precioMaximo: price } : {}),
      ...(this.availability() !== 'todos' ? { disponible: this.availability() === 'true' } : {}),
    });
  }

  changePage(step: number) {
    const next = this.page() + step;
    if (next < 0 || (step > 0 && !this.hasNext)) return;
    this.page.set(next);
    void this.searchProducts();
  }

  async toggleCategoryAvailability(category: ApiCategory) {
    this.updatingCategoryId.set(category.id);
    this.error.set('');
    try {
      await this.api.changeCategoryAvailability(category.id, !category.disponibilidad);
      this.categories.set(await this.api.listCategories());
      await this.searchProducts();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo cambiar la disponibilidad de la categoría.');
    } finally {
      this.updatingCategoryId.set(null);
    }
  }

  add(product: ProductoCarta) {
    if (!product.canAddToCart()) { this.error.set('Este producto no está disponible.'); return; }
    this.coupon.set(null);
    this.couponError.set('');
    const existing = this.cart().find((line) => line.product.id === product.id);
    if (existing) {
      if (existing.quantity >= 20) { this.error.set('Máximo 20 unidades por producto.'); return; }
      this.cart.update((lines) => lines.map((line) => line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line));
    } else { this.cart.update((lines) => [...lines, { product, quantity: 1 }]); }
  }

  async validateCoupon() {
    this.couponError.set('');
    this.coupon.set(null);
    if (!this.couponCode().trim() || !this.cart().length) { this.couponError.set('Añade productos e introduce un cupón.'); return; }
    try {
      const result = await this.api.validateCoupon(this.couponCode().trim().toUpperCase(), this.subtotal, this.session.email() || undefined);
      this.coupon.set(result);
      this.couponError.set(result.valido ? '' : result.mensaje);
    } catch (error) { this.couponError.set(couponApiError(error)); }
  }

  async confirm() {
    if (!this.cart().length) { this.error.set('Añade al menos un producto.'); return; }
    try {
      const order = await this.api.createOrder(
        this.cart().map((line) => ({ productoId: line.product.id, cantidad: line.quantity })),
        this.coupon()?.valido ? this.couponCode().trim() : undefined,
      );
      this.cart.set([]); this.coupon.set(null); this.couponCode.set('');
      this.success.set(`Pedido #${order.numeroTurno} creado correctamente.`);
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo crear el pedido.'); }
  }

  async openProductForm(product?: ProductoCarta) {
    this.editingId.set(product?.id ?? null);
    this.draft.set({
      name: product?.name ?? '', description: product?.description ?? '', price: product ? String(product.price) : '',
      categoryId: String(this.categories().find((item) => item.nombre === product?.category)?.id ?? ''),
      allergenIds: [],
    });
    this.showProductModal.set(true);
    this.categoriesLoading.set(true);
    this.allergensLoading.set(true);
    this.categoryError.set('');
    this.allergenError.set('');

    const [categoriesResult, allergensResult] = await Promise.allSettled([
      this.api.listCategories(),
      this.api.listAllergens(),
    ]);

    if (categoriesResult.status === 'fulfilled') {
      this.categories.set(categoriesResult.value);
      const selectedCategory = categoriesResult.value.find((item) => item.nombre === product?.category);
      if (selectedCategory) this.draft.update((draft) => ({ ...draft, categoryId: String(selectedCategory.id) }));
    } else {
      this.categoryError.set(apiErrorMessage(categoriesResult.reason, 'No se pudieron cargar las categorías.'));
    }
    this.categoriesLoading.set(false);

    if (allergensResult.status === 'fulfilled') {
      this.allergens.set(allergensResult.value);
      const allergenIds = product
        ? allergensResult.value
          .filter((allergen) => product.allergens.some((name) => name.toLocaleLowerCase() === allergen.nombre.toLocaleLowerCase()))
          .map((allergen) => allergen.id)
        : [];
      this.draft.update((draft) => ({ ...draft, allergenIds }));
    } else {
      this.allergenError.set(apiErrorMessage(allergensResult.reason, 'No se pudieron cargar los alérgenos.'));
    }
    this.allergensLoading.set(false);
  }

  async saveProduct() {
    if (this.categoriesLoading() || this.allergensLoading()) return;
    if (this.categoryError()) {
      this.error.set('No se puede guardar hasta que se carguen las categorías.');
      return;
    }
    if (this.allergenError() && this.editingId() !== null) {
      this.error.set('No se puede editar el producto sin cargar sus alérgenos, porque podrían perderse los que ya tiene.');
      return;
    }
    const draft = this.draft();
    const price = Number(String(draft.price).replace(',', '.'));
    const categoryId = Number(draft.categoryId);
    if (!draft.name.trim() || !categoryId || !Number.isFinite(price) || price <= 0) { this.error.set('Completa nombre, categoría y precio.'); return; }
    const payload = { nombre: draft.name.trim(), descripcion: draft.description.trim(), precio: price, idCategoria: categoryId, idAlergenos: draft.allergenIds };
    try {
      if (this.editingId() === null) await this.api.createProduct(payload); else await this.api.updateProduct(this.editingId() as number, payload);
      this.showProductModal.set(false); this.success.set('Producto guardado correctamente.');
      await this.load();
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo guardar el producto.'); }
  }

  async toggleAvailability(product: ProductoCarta) {
    try {
      await this.api.changeProductAvailability(product.id, !product.productAvailable);
      await this.searchProducts();
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo cambiar disponibilidad.'); }
  }

  async deactivate(product: ProductoCarta) {
    try { await this.api.deactivateProduct(product.id); await this.load(); } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo dar de baja.'); }
  }

  async detail(product: ProductoCarta) {
    try {
      const details = await this.api.getProduct(product.id);
      const category = this.categories().find((item) => item.nombre === details.categoriaNombre);
      this.selectedProduct.set(crearProductoCarta(details, category?.disponibilidad ?? true));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo cargar el detalle.');
    }
  }
  login() { void this.router.navigateByUrl('/login'); }
  home() {
    const destination = this.session.role() === 'ADMIN'
      ? '/administracion'
      : this.session.role() === 'BARISTA'
        ? '/barista'
        : this.session.role() === 'CLIENTE'
          ? '/cliente'
          : '/inicio';
    void this.router.navigateByUrl(destination);
  }
}
