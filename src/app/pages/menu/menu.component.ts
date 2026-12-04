import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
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
import { ApiCategory, ApiCouponValidation, ProductoCarta, crearProductoCarta } from '../../models/coffeestation.models';

interface CartLine { product: ProductoCarta; quantity: number; }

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
  readonly selectedProduct = signal<ProductoCarta | null>(null);
  readonly showProductModal = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly draft = signal({ name: '', description: '', price: '', categoryId: '', allergenIds: '' });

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

  async load() {
    this.loading.set(true);
    try {
      this.categories.set(await this.api.listCategories());
      this.searchProducts();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo cargar la carta.');
      this.loading.set(false);
    }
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

  add(product: ProductoCarta) {
    if (!product.canAddToCart()) { this.error.set('Este producto no está disponible.'); return; }
    const existing = this.cart().find((line) => line.product.id === product.id);
    if (existing) {
      if (existing.quantity >= 20) { this.error.set('Máximo 20 unidades por producto.'); return; }
      this.cart.update((lines) => lines.map((line) => line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line));
    } else { this.cart.update((lines) => [...lines, { product, quantity: 1 }]); }
  }

  async validateCoupon() {
    this.couponError.set('');
    if (!this.couponCode().trim() || !this.cart().length) { this.couponError.set('Añade productos e introduce un cupón.'); return; }
    try {
      const result = await this.api.validateCoupon(this.couponCode().trim().toUpperCase(), this.subtotal, this.session.name() || undefined);
      this.coupon.set(result);
      this.couponError.set(result.valido ? '' : result.mensaje);
    } catch (error) { this.couponError.set(error instanceof Error ? error.message : 'No se pudo validar el cupón.'); }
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

  openProductForm(product?: ProductoCarta) {
    this.editingId.set(product?.id ?? null);
    this.draft.set({
      name: product?.name ?? '', description: product?.description ?? '', price: product ? String(product.price) : '',
      categoryId: String(this.categories().find((item) => item.nombre === product?.category)?.id ?? ''),
      allergenIds: '',
    });
    this.showProductModal.set(true);
  }

  async saveProduct() {
    const draft = this.draft();
    const price = Number(String(draft.price).replace(',', '.'));
    const categoryId = Number(draft.categoryId);
    if (!draft.name.trim() || !categoryId || !Number.isFinite(price) || price <= 0) { this.error.set('Completa nombre, categoría y precio.'); return; }
    const ids = draft.allergenIds.trim() ? draft.allergenIds.split(',').map((value) => Number(value.trim())) : [];
    if (ids.some((id) => !Number.isInteger(id) || id <= 0)) { this.error.set('Los IDs de alérgenos no son válidos.'); return; }
    const payload = { nombre: draft.name.trim(), descripcion: draft.description.trim(), precio: price, idCategoria: categoryId, idAlergenos: ids };
    try {
      if (this.editingId() === null) await this.api.createProduct(payload); else await this.api.updateProduct(this.editingId() as number, payload);
      this.showProductModal.set(false); this.success.set('Producto guardado correctamente.'); await this.load();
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
  home() { void this.router.navigateByUrl(this.session.role() === 'CLIENTE' ? '/cliente' : '/inicio'); }
}
