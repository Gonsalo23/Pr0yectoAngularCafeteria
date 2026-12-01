import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import {
  ApiCategory,
  ApiCouponValidation,
  ApiOrder,
  ApiProduct,
  CafeteriaApiService,
  CreateCoupon,
} from './cafeteria-api.service';

interface Product {
  id: number;
  name: string;
  category: string;
  description: string;
  price: number;
  allergens: string[];
  available: boolean;
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface Order {
  backendId: number;
  id: string;
  time: string;
  age: string;
  state: string;
  stateCode: string;
  items: string[];
  total: number;
}

@Component({
  selector: 'app-root',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly api = inject(CafeteriaApiService);

  authMode = signal<'login' | 'register'>('login');
  screen = signal<'auth' | 'pos' | 'orders' | 'reports' | 'client'>('auth');
  role = signal<'ADMIN' | 'BARISTA' | 'CLIENTE'>('CLIENTE');
  activeCategory = signal('Todos');
  search = signal('');
  selectedAllergen = signal('Sin alérgeno');
  couponCode = signal('');
  clientName = signal('Ana López');
  clientEmail = signal('');
  showProductModal = signal(false);
  showCouponModal = signal(false);
  orderTab = signal<'active' | 'history' | 'cancelled'>('active');
  apiError = signal('');
  successMessage = signal('');
  apiLoading = signal(false);
  categories = signal<ApiCategory[]>([]);
  products = signal<Product[]>([]);
  orders = signal<Order[]>([]);
  couponValidation = signal<ApiCouponValidation | null>(null);
  dailySales = signal<{ orders: number; total: number; base: number; tax: number } | null>(null);
  topProducts = signal<{ name: string; sold: number }[]>([]);
  cart = signal<CartItem[]>([]);

  productDraft = {
    name: '',
    description: '',
    price: '' as string | number,
    categoryId: '',
    noAllergens: false,
  };
  couponDraft = {
    code: '',
    type: 'porcentaje' as 'porcentaje' | 'fijo',
    value: '' as string | number,
    maxUses: '' as string | number,
    minimum: '0' as string | number,
    start: new Date().toISOString().slice(0, 10),
    end: new Date().toISOString().slice(0, 10),
    email: '',
  };

  filteredProducts = computed(() => {
    const category = this.activeCategory();
    const query = this.search().trim().toLowerCase();
    const allergen = this.selectedAllergen();
    return this.products().filter((product) => {
      const matchesCategory = category === 'Todos' || product.category === category;
      const matchesSearch = !query || product.name.toLowerCase().includes(query);
      const matchesAllergen = allergen === 'Sin alérgeno' || !product.allergens.includes(allergen);
      return matchesCategory && matchesSearch && matchesAllergen;
    });
  });

  orderColumns = computed(() => {
    if (this.orderTab() === 'history') return ['ENTREGADO'];
    if (this.orderTab() === 'cancelled') return ['CANCELADO'];
    return ['PENDIENTE', 'EN PREPARACIÓN', 'LISTO PARA RECOGER'];
  });

  currentOrder = computed(() =>
    this.orders().find((order) => order.state !== 'ENTREGADO' && order.state !== 'CANCELADO'),
  );

  get subtotal() {
    return this.cart().reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  }

  get discount() {
    return this.couponValidation()?.descuentoAplicado ?? 0;
  }

  get total() {
    return Math.max(0, this.subtotal - this.discount);
  }

  get availableCategoryNames() {
    return ['Todos', ...this.categories().map((category) => category.nombre)];
  }

  get availableAllergens() {
    return [...new Set(this.products().flatMap((product) => product.allergens))].sort();
  }

  setRole(role: 'ADMIN' | 'BARISTA' | 'CLIENTE') {
    this.role.set(role);
  }

  async enter() {
    this.screen.set(this.role() === 'CLIENTE' ? 'client' : 'pos');
    await this.loadData();
  }

  register() {
    this.apiError.set('El backend todavía no dispone de endpoints de registro ni autenticación.');
  }

  async navigate(screen: 'pos' | 'orders' | 'reports') {
    this.screen.set(screen);
    this.successMessage.set('');
    if (screen === 'reports') {
      await this.loadReports();
    } else if (screen === 'orders') {
      await this.loadOrders();
    }
  }

  addToCart(product: Product) {
    if (!product.available) {
      this.apiError.set('Este producto no está disponible para pedidos.');
      return;
    }
    this.apiError.set('');
    const existing = this.cart().find((item) => item.product.id === product.id);
    if (existing) {
      if (existing.quantity >= 20) {
        this.apiError.set('El backend permite un máximo de 20 unidades por producto.');
        return;
      }
      this.cart.update((items) => items.map((item) =>
        item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item,
      ));
    } else {
      this.cart.update((items) => [...items, { product, quantity: 1 }]);
    }
    this.couponValidation.set(null);
  }

  async confirmOrder() {
    if (!this.cart().length) {
      this.apiError.set('Añade al menos un producto antes de confirmar el pedido.');
      return;
    }
    this.apiError.set('');
    this.successMessage.set('');
    try {
      const order = await this.api.createOrder(
        this.cart().map(({ product, quantity }) => ({
          productoId: product.id,
          cantidad: quantity,
        })),
        this.couponValidation()?.valido ? this.couponCode().trim() : undefined,
      );
      this.cart.set([]);
      this.couponValidation.set(null);
      this.couponCode.set('');
      this.successMessage.set(`Pedido #${order.numeroTurno} creado correctamente.`);
      if (this.role() === 'CLIENTE') {
        this.orders.update((orders) => [this.mapOrder(order), ...orders]);
      } else {
        await this.loadOrders();
      }
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  async validateCoupon() {
    const code = this.couponCode().trim().toUpperCase();
    if (!code) {
      this.couponValidation.set(null);
      this.apiError.set('Introduce un código de cupón.');
      return;
    }
    if (!this.cart().length) {
      this.apiError.set('Añade productos al pedido antes de validar el cupón.');
      return;
    }
    try {
      const result = await this.api.validateCoupon(code, this.subtotal, this.clientEmail() || undefined);
      this.couponValidation.set(result);
      this.apiError.set(result.valido ? '' : result.mensaje);
    } catch (error) {
      this.couponValidation.set(null);
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  logout() {
    this.screen.set('auth');
    this.cart.set([]);
    this.couponValidation.set(null);
  }

  setOrderTab(tab: 'active' | 'history' | 'cancelled') {
    this.orderTab.set(tab);
  }

  async prepareOrder(order: Order) {
    await this.changeOrderState(order, 'en_preparacion');
  }

  async cancelOrder(order: Order) {
    await this.changeOrderState(order, 'cancelado');
  }

  async readyOrder(order: Order) {
    await this.changeOrderState(order, 'listo');
  }

  async deliveredOrder(order: Order) {
    await this.changeOrderState(order, 'entregado');
  }

  async toggleCategoryAvailability(category: ApiCategory) {
    try {
      await this.api.changeCategoryAvailability(category.id, !category.disponibilidad);
      this.successMessage.set(
        `Categoría ${category.nombre}: ${category.disponibilidad ? 'agotada' : 'disponible'}.`,
      );
      await this.loadData();
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  async toggleCategoryByName(name: string) {
    const category = this.categories().find((item) => item.nombre === name);
    if (!category) {
      this.apiError.set(`No se encontró la categoría ${name} en el backend.`);
      return;
    }
    await this.toggleCategoryAvailability(category);
  }

  async createProduct() {
    const categoryId = Number(this.productDraft.categoryId);
    const price = Number(String(this.productDraft.price).replace(',', '.'));
    if (!this.productDraft.name.trim() || !categoryId || !Number.isFinite(price) || price <= 0) {
      this.apiError.set('Completa nombre, categoría y un precio mayor que cero.');
      return;
    }
    if (!this.productDraft.noAllergens) {
      this.apiError.set('Confirma que el producto no contiene alérgenos; el backend aún no ofrece catálogo de alérgenos.');
      return;
    }
    try {
      await this.api.createProduct({
        nombre: this.productDraft.name.trim(),
        descripcion: this.productDraft.description.trim(),
        precio: price,
        idCategoria: categoryId,
        idAlergenos: [],
      });
      this.showProductModal.set(false);
      this.productDraft = {
        name: '',
        description: '',
        price: '',
        categoryId: '',
        noAllergens: false,
      };
      this.successMessage.set('Producto creado correctamente.');
      await this.loadData();
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  async createCoupon() {
    const value = Number(String(this.couponDraft.value).replace(',', '.'));
    const maxUses = Number(this.couponDraft.maxUses);
    const minimum = Number(String(this.couponDraft.minimum).replace(',', '.'));
    if (!this.couponDraft.code.trim() || !Number.isFinite(value) || value <= 0 || !Number.isInteger(maxUses) || maxUses <= 0) {
      this.apiError.set('Completa un código, valor válido y un máximo de usos positivo.');
      return;
    }
    if (this.couponDraft.end < this.couponDraft.start) {
      this.apiError.set('La fecha de fin no puede ser anterior a la fecha de inicio.');
      return;
    }
    const coupon: CreateCoupon = {
      codigo: this.couponDraft.code.trim().toUpperCase(),
      tipo: this.couponDraft.type,
      valor: value,
      fechaInicio: `${this.couponDraft.start}T00:00:00`,
      fechaFin: `${this.couponDraft.end}T23:59:59`,
      maxUsos: maxUses,
      importeMinimo: Number.isFinite(minimum) && minimum >= 0 ? minimum : 0,
      ...(this.couponDraft.email.trim() ? { emailCliente: this.couponDraft.email.trim() } : {}),
    };
    try {
      await this.api.createCoupon(coupon);
      this.showCouponModal.set(false);
      this.successMessage.set(`Cupón ${coupon.codigo} creado correctamente.`);
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  private async loadData() {
    this.apiLoading.set(true);
    this.apiError.set('');
    try {
      const [products, categories, orders] = await Promise.all([
        this.api.listProducts(),
        this.api.listCategories(),
        this.role() === 'CLIENTE' ? Promise.resolve([]) : this.api.listOrders(),
      ]);
      this.categories.set(categories);
      this.products.set(products.map((product) => this.mapProduct(product)));
      this.orders.set(orders.map((order) => this.mapOrder(order)));
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    } finally {
      this.apiLoading.set(false);
    }
  }

  private async loadOrders() {
    try {
      this.orders.set((await this.api.listOrders()).map((order) => this.mapOrder(order)));
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  private async loadReports() {
    const today = new Date();
    const date = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-');
    try {
      const [sales, ranking] = await Promise.all([
        this.api.dailySales(date),
        this.api.productRanking(date, date),
      ]);
      this.dailySales.set({
        orders: sales.numPedidos,
        total: sales.total,
        base: sales.base,
        tax: sales.iva,
      });
      this.topProducts.set(ranking.map((item) => ({
        name: item.nombre,
        sold: item.totalVendido,
      })));
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  private async changeOrderState(order: Order, state: string) {
    try {
      const updated = await this.api.changeOrderState(order.backendId, state);
      this.orders.update((orders) =>
        orders.map((item) => item.backendId === updated.id ? this.mapOrder(updated) : item),
      );
      this.successMessage.set(`Pedido ${order.id} actualizado.`);
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  private mapProduct(product: ApiProduct): Product {
    const category = this.categories().find((item) => item.nombre === product.categoriaNombre);
    return {
      id: product.id,
      name: product.nombre,
      category: product.categoriaNombre,
      description: product.descripcion ?? '',
      price: product.precio,
      allergens: product.alergenos ?? [],
      available: product.disponible && (category?.disponibilidad ?? true),
    };
  }

  private mapOrder(order: ApiOrder): Order {
    const date = new Date(order.fecha);
    return {
      backendId: order.id,
      id: `#${order.numeroTurno}`,
      time: date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
      age: date.toLocaleDateString('es-ES'),
      state: this.displayOrderState(order.estado),
      stateCode: order.estado,
      items: order.lineas.map((line) => `${line.cantidad} × ${line.productoNombre}`),
      total: order.lineas.reduce((sum, line) => sum + line.subtotal, 0),
    };
  }

  private displayOrderState(state: string): string {
    const labels: Record<string, string> = {
      pendiente: 'PENDIENTE',
      en_preparacion: 'EN PREPARACIÓN',
      listo: 'LISTO PARA RECOGER',
      entregado: 'ENTREGADO',
      cancelado: 'CANCELADO',
    };
    return labels[state.toLowerCase()] ?? state.toUpperCase();
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { message?: string; detail?: string; error?: string } | string | null;
      if (typeof body === 'string' && body.trim()) return body;
      if (body && typeof body === 'object') {
        const message = body.message ?? body.detail ?? body.error;
        if (message) return message;
      }
      if (error.status === 0) {
        return 'No se pudo conectar con el backend. Comprueba que Spring Boot está iniciado en el puerto 8081.';
      }
      return `Error del backend (${error.status}): ${error.statusText || 'solicitud no completada'}.`;
    }
    return error instanceof Error ? error.message : 'Se produjo un error inesperado.';
  }
}
