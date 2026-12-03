import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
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
import { AuthRole, AuthSessionService } from './auth-session.service';
import {
  ApiPage,
  LineaCarrito,
  ProductoCarta,
  ProductSearch,
  crearProductoCarta,
} from './models/coffeestation.models';
import { StatusToastComponent } from './shared/status-toast.component';
import { Subject, catchError, debounceTime, filter, of, switchMap, timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

class CartItem extends LineaCarrito {
  get product() {
    return this.producto;
  }

  get quantity() {
    return this.cantidad;
  }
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
    RouterOutlet,
    StatusToastComponent,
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
export class App implements OnInit {
  private readonly api = inject(CafeteriaApiService);
  private readonly authSession = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productSearchRequests = new Subject<ProductSearch>();

  authMode = signal<'login' | 'register'>('login');
  screen = signal<'public' | 'auth' | 'pos' | 'orders' | 'reports' | 'client' | 'barista-home' | 'admin-home'>('public');
  role = signal<'PUBLICO' | AuthRole>('PUBLICO');
  activeCategory = signal('Todos');
  search = signal('');
  selectedAllergen = signal('Sin alérgeno');
  allergenIdToExclude = signal<string | number>('');
  availabilityFilter = signal<'todos' | 'true' | 'false'>('todos');
  maximumPrice = signal<string | number>('');
  productPage = signal(0);
  readonly productPageSize = 12;
  productTotal = signal(0);
  couponCode = signal('');
  clientName = signal('');
  clientEmail = signal('');
  authPassword = signal('');
  authBusy = signal(false);
  showProductModal = signal(false);
  editingProductId = signal<number | null>(null);
  showCouponModal = signal(false);
  productDetail = signal<ProductoCarta | null>(null);
  orderDetail = signal<ApiOrder | null>(null);
  orderTab = signal<'active' | 'history' | 'cancelled'>('active');
  apiError = signal('');
  successMessage = signal('');
  apiLoading = signal(false);
  categories = signal<ApiCategory[]>([]);
  products = signal<ProductoCarta[]>([]);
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
    allergenIds: '',
    confirmAllergens: false,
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
  pendingOrders = computed(() => this.orders().filter((order) => order.state === 'PENDIENTE'));
  preparingOrders = computed(() => this.orders().filter((order) => order.state === 'EN PREPARACIÓN'));
  readyOrders = computed(() => this.orders().filter((order) => order.state === 'LISTO PARA RECOGER'));

  ngOnInit() {
    const role = this.authSession.role();
    if (this.authSession.authenticated && role) {
      this.role.set(role);
      this.clientName.set(this.authSession.name());
      this.screen.set(this.screenForRole(role));
    }

    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => {
      const screen = this.router.routerState.snapshot.root.firstChild?.data['screen'];
      if (typeof screen !== 'string') return;
      const changed = this.screen() !== screen;
      this.screen.set(screen as ReturnType<typeof this.screen>);
      if (changed && screen === 'pos') this.requestProducts();
      if (changed && screen === 'client' && this.authSession.authenticated) void this.loadOrders();
      if (changed && ['orders', 'barista-home', 'admin-home'].includes(screen)) void this.loadOrders();
      if (changed && ['reports', 'admin-home'].includes(screen)) void this.loadReports();
    });

    this.productSearchRequests.pipe(
      debounceTime(250),
      switchMap((filters) => this.api.searchProducts(filters).pipe(
        catchError((error: unknown) => {
          this.apiError.set(this.getErrorMessage(error));
          this.apiLoading.set(false);
          return of(null);
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((page: ApiPage<ApiProduct> | null) => {
      if (!page) return;
      this.productTotal.set(page.totalElements);
      this.products.set(page.content.map((product) => this.mapProduct(product)));
      this.apiLoading.set(false);
    });

    timer(0, 15_000).pipe(
      switchMap(() => this.authSession.authenticated
        ? this.api.listOrders$().pipe(
          catchError((error: unknown) => {
            this.apiError.set(this.getErrorMessage(error));
            return of(null);
          }),
        )
        : of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((page) => {
      if (page) this.orders.set(page.content.map((order) => this.mapOrder(order)));
    });

    if (!this.router.url || this.router.url === '/') {
      const initialPath = role ? this.pathForScreen(this.screenForRole(role)) : '/inicio';
      void this.router.navigateByUrl(initialPath, { replaceUrl: true });
    }
    void this.loadData();
    if (role === 'ADMIN' && this.authSession.authenticated) void this.loadReports();
  }

  get subtotal() {
    return this.cart().reduce((sum, item) => sum + item.subtotal, 0);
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

  get todayLabel() {
    return new Intl.DateTimeFormat('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date()).toLocaleUpperCase('es-ES');
  }

  get availableAllergens() {
    return [...new Set(this.products().flatMap((product) => product.allergens))].sort();
  }

  get hasNextProductPage() {
    return (this.productPage() + 1) * this.productPageSize < this.productTotal();
  }

  searchProducts() {
    this.productPage.set(0);
    this.requestProducts();
  }

  changeProductPage(step: number) {
    const nextPage = this.productPage() + step;
    if (nextPage < 0 || (step > 0 && !this.hasNextProductPage)) return;
    this.productPage.set(nextPage);
    this.requestProducts();
  }

  private requestProducts() {
    const selectedCategory = this.categories().find(
      (category) => category.nombre === this.activeCategory(),
    );
    const rawPrice = String(this.maximumPrice()).trim();
    const price = rawPrice
      ? Number(rawPrice.replace(',', '.'))
      : undefined;
    const rawAllergenId = String(this.allergenIdToExclude()).trim();
    const allergenId = rawAllergenId
      ? Number(rawAllergenId)
      : undefined;
    const availability = this.availabilityFilter();
    const filters: ProductSearch = {
      page: this.productPage(),
      size: this.productPageSize,
      sort: 'nombre,asc',
      ...(selectedCategory ? { categoriaId: selectedCategory.id } : {}),
      ...(this.search().trim() ? { nombre: this.search().trim() } : {}),
      ...(price !== undefined && Number.isFinite(price) && price >= 0
        ? { precioMaximo: price }
        : {}),
      ...(availability !== 'todos' ? { disponible: availability === 'true' } : {}),
      ...(allergenId !== undefined && Number.isInteger(allergenId) && allergenId > 0
        ? { excluirAlergenoId: allergenId }
        : {}),
    };
    this.apiLoading.set(true);
    this.apiError.set('');
    this.productSearchRequests.next(filters);
  }

  goTo(screen: ReturnType<typeof this.screen>) {
    this.screen.set(screen);
    void this.router.navigateByUrl(this.pathForScreen(screen));
  }

  private pathForScreen(screen: ReturnType<typeof this.screen>): string {
    const paths: Record<ReturnType<typeof this.screen>, string> = {
      public: '/inicio',
      auth: '/login',
      pos: '/carta',
      orders: '/pedidos',
      reports: '/informes',
      client: '/cliente',
      'barista-home': '/barista',
      'admin-home': '/administracion',
    };
    return paths[screen];
  }

  openSignIn() {
    this.authMode.set('login');
    this.goTo('auth');
  }

  openRegistration() {
    this.authMode.set('register');
    this.goTo('auth');
  }

  async enter() {
    const email = this.clientEmail().trim();
    const password = this.authPassword();
    if (!email || !password) {
      this.apiError.set('Introduce tu correo y contraseña para continuar.');
      return;
    }

    this.authBusy.set(true);
    this.apiError.set('');
    try {
      const response = await this.api.login(email, password);
      const role = this.parseRole(response.rol);
      this.authSession.start({
        token: response.token,
        name: response.nombre,
        role,
        expiresInSeconds: response.expiraEnSegundos,
      });
      this.role.set(role);
      this.clientName.set(response.nombre);
      this.authPassword.set('');
      this.goTo(this.screenForRole(role));
      await this.loadData();
      await this.loadOrders();
      if (role === 'ADMIN') await this.loadReports();
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    } finally {
      this.authBusy.set(false);
    }
  }

  async register() {
    const name = this.clientName().trim();
    const email = this.clientEmail().trim();
    const password = this.authPassword();
    if (!name || !email || password.length < 8) {
      this.apiError.set('Introduce tu nombre, un correo válido y una contraseña de al menos 8 caracteres.');
      return;
    }

    this.authBusy.set(true);
    this.apiError.set('');
    try {
      await this.api.register(name, email, password);
      this.authPassword.set('');
      this.authMode.set('login');
      this.role.set('PUBLICO');
      this.successMessage.set('Cuenta creada. Ya puedes iniciar sesión.');
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    } finally {
      this.authBusy.set(false);
    }
  }

  async navigate(screen: 'pos' | 'orders' | 'reports' | 'barista-home' | 'admin-home') {
    this.goTo(screen);
    this.successMessage.set('');
    if (screen === 'reports' || screen === 'admin-home') {
      await this.loadReports();
    }
    if (screen === 'orders' || screen === 'barista-home' || screen === 'admin-home') {
      await this.loadOrders();
    }
  }

  addToCart(product: ProductoCarta) {
    if (!product.canAddToCart()) {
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
        item.product.id === product.id ? new CartItem(product, item.quantity + 1) : item,
      ));
    } else {
      this.cart.update((items) => [...items, new CartItem(product, 1)]);
    }
    this.couponValidation.set(null);
  }

  async toggleProductAvailability(product: ProductoCarta) {
    const available = !product.productAvailable;
    try {
      await this.api.changeProductAvailability(product.id, available);
      const categoryAvailable = this.categories().find(
        (category) => category.nombre === product.category,
      )?.disponibilidad ?? true;
      this.products.update((products) => products.map((item) =>
        item.id === product.id
          ? crearProductoCarta({
              id: item.id,
              nombre: item.name,
              descripcion: item.description,
              precio: item.price,
              disponible: available,
              activo: true,
              categoriaNombre: item.category,
              alergenos: item.allergens,
            }, categoryAvailable)
          : item,
      ));
      this.successMessage.set(
        `${product.name}: ${available ? 'disponible' : 'no disponible'}.`,
      );
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  async loadProductDetails(product: ProductoCarta) {
    try {
      const details = await this.api.getProduct(product.id);
      this.productDetail.set(this.mapProduct(details));
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  async loadOrderDetails(order: Order) {
    try {
      this.orderDetail.set(await this.api.getOrder(order.backendId));
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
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
    this.authSession.clear();
    this.role.set('PUBLICO');
    this.goTo('public');
    this.cart.set([]);
    this.couponValidation.set(null);
    this.authPassword.set('');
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

  openProductForm(product?: ProductoCarta) {
    this.editingProductId.set(product?.id ?? null);
    this.productDraft = {
      name: product?.name ?? '',
      description: product?.description ?? '',
      price: product?.price ?? '',
      categoryId: String(this.categories().find((category) => category.nombre === product?.category)?.id ?? ''),
      allergenIds: '',
      confirmAllergens: false,
    };
    this.showProductModal.set(true);
  }

  async saveProduct() {
    const categoryId = Number(this.productDraft.categoryId);
    const price = Number(String(this.productDraft.price).replace(',', '.'));
    if (!this.productDraft.name.trim() || !categoryId || !Number.isFinite(price) || price <= 0) {
      this.apiError.set('Completa nombre, categoría y un precio mayor que cero.');
      return;
    }
    const allergenIds = this.productDraft.allergenIds.trim()
      ? this.productDraft.allergenIds.split(',').map((id) => Number(id.trim()))
      : [];
    if (allergenIds.some((id) => !Number.isInteger(id) || id <= 0)) {
      this.apiError.set('Los IDs de alérgenos deben ser números enteros positivos separados por comas.');
      return;
    }
    if (!this.productDraft.confirmAllergens) {
      this.apiError.set('Confirma que la lista de alérgenos es completa; la API solo devuelve sus nombres.');
      return;
    }
    try {
      const payload = {
        nombre: this.productDraft.name.trim(),
        descripcion: this.productDraft.description.trim(),
        precio: price,
        idCategoria: categoryId,
        idAlergenos: allergenIds,
      };
      const editingId = this.editingProductId();
      if (editingId === null) {
        await this.api.createProduct(payload);
      } else {
        await this.api.updateProduct(editingId, payload);
      }
      this.showProductModal.set(false);
      this.editingProductId.set(null);
      this.productDraft = {
        name: '',
        description: '',
        price: '',
        categoryId: '',
        allergenIds: '',
        confirmAllergens: false,
      };
      this.successMessage.set(editingId === null ? 'Producto creado correctamente.' : 'Producto actualizado correctamente.');
      await this.loadData();
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
    }
  }

  async deactivateProduct(product: ProductoCarta) {
    if (!confirm(`¿Quieres dar de baja "${product.name}"?`)) return;
    try {
      await this.api.deactivateProduct(product.id);
      this.successMessage.set(`${product.name} se ha dado de baja.`);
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
      const categories = await this.api.listCategories();
      this.categories.set(categories);
      this.requestProducts();
      if (this.authSession.authenticated) await this.loadOrders();
    } catch (error) {
      this.apiError.set(this.getErrorMessage(error));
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

  private mapProduct(product: ApiProduct): ProductoCarta {
    const category = this.categories().find((item) => item.nombre === product.categoriaNombre);
    return crearProductoCarta(product, category?.disponibilidad ?? true);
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

  private parseRole(role: string): AuthRole {
    const normalized = role.toUpperCase();
    if (normalized === 'ADMIN' || normalized === 'BARISTA' || normalized === 'CLIENTE') {
      return normalized;
    }
    throw new Error('El backend devolvió un rol no reconocido.');
  }

  private screenForRole(role: AuthRole) {
    if (role === 'CLIENTE') return 'client' as const;
    return role === 'BARISTA' ? 'barista-home' as const : 'admin-home' as const;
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
