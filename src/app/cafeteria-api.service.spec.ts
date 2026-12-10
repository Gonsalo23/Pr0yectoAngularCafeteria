import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CafeteriaApiService } from './cafeteria-api.service';
import { authInterceptor } from './auth.interceptor';
import { AuthSessionService } from './auth-session.service';
import { firstValueFrom } from 'rxjs';

describe('CafeteriaApiService', () => {
  let api: CafeteriaApiService;
  let http: HttpTestingController;
  let session: AuthSessionService;

  beforeEach(() => {
    localStorage.removeItem('coffee-station-session');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(CafeteriaApiService);
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(AuthSessionService);
  });

  afterEach(() => {
    http.verify();
    session.clear();
  });

  it('posts login credentials to the backend without a bearer token', async () => {
    const login = api.login('client@example.com', 'password123');
    const request = http.expectOne('/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'client@example.com', password: 'password123' });
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({
      token: 'jwt-token',
      tipo: 'Bearer',
      expiraEnSegundos: 3600,
      nombre: 'Cliente',
      rol: 'CLIENTE',
    });
    expect((await login).token).toBe('jwt-token');
  });

  it('registers customer accounts using the Spring request fields', async () => {
    const registration = api.register('Cliente', '12345678Z', 'client@example.com', 'password123');
    const request = http.expectOne('/auth/registro');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      nombre: 'Cliente',
      dni: '12345678Z',
      email: 'client@example.com',
      password: 'password123',
    });
    request.flush({ id: 7, nombre: 'Cliente', email: 'client@example.com', rol: 'cliente' });
    expect((await registration).id).toBe(7);
  });

  it('loads categories and updates their backend availability', async () => {
    const categories = api.listCategories();
    const getRequest = http.expectOne('/categorias');
    expect(getRequest.request.method).toBe('GET');
    getRequest.flush([]);
    expect(await categories).toEqual([]);

    const update = api.changeCategoryAvailability(3, false);
    const patchRequest = http.expectOne('/categorias/3/disponibilidad');
    expect(patchRequest.request.method).toBe('PATCH');
    expect(patchRequest.request.body).toEqual({ disponibilidad: false });
    patchRequest.flush(null);
    await update;
  });

  it('loads allergens for product editing', async () => {
    const allergens = api.listAllergens();
    const request = http.expectOne('/api/v1/alergenos');
    expect(request.request.method).toBe('GET');
    request.flush([{ id: 1, nombre: 'Gluten' }, { id: 2, nombre: 'Leche' }]);

    expect(await allergens).toEqual([{ id: 1, nombre: 'Gluten' }, { id: 2, nombre: 'Leche' }]);
  });

  it('sends the stored JWT as a bearer token to protected API calls', async () => {
    session.start({
      token: 'jwt-token',
      name: 'Barista',
      role: 'BARISTA',
      expiresInSeconds: 3600,
    });
    const orders = api.listOrders();
    const request = http.expectOne('/pedidos?page=0&size=100&sort=fecha,desc');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-token');
    request.flush({ content: [], totalElements: 0 });
    expect(await orders).toEqual([]);
  });

  it('loads the paginated products from the Spring API', async () => {
    const productsRequest = api.listProducts();
    const request = http.expectOne(
      (candidate) => candidate.url === '/productos' && candidate.params.get('size') === '100',
    );
    expect(request.request.method).toBe('GET');
    request.flush({ content: [], totalElements: 0 });
    expect(await productsRequest).toEqual([]);
  });

  it('sends product filters and pagination as query parameters', async () => {
    const products = api.searchProducts({
      categoriaId: 3,
      nombre: 'latte',
      precioMaximo: 4.5,
      disponible: true,
      excluirAlergenoId: 2,
      page: 1,
      size: 12,
    });
    const result = firstValueFrom(products);
    const request = http.expectOne((candidate) =>
      candidate.url === '/productos'
      && candidate.params.get('categoriaId') === '3'
      && candidate.params.get('nombre') === 'latte'
      && candidate.params.get('precioMaximo') === '4.5'
      && candidate.params.get('disponible') === 'true'
      && candidate.params.get('excluirAlergenoId') === '2'
      && candidate.params.get('page') === '1'
      && candidate.params.get('size') === '12',
    );
    request.flush({ content: [], totalElements: 0 });
    expect((await result).totalElements).toBe(0);
  });

  it('fetches a product by its backend ID', async () => {
    const product = api.getProduct(7);
    const request = http.expectOne('/productos/7');
    expect(request.request.method).toBe('GET');
    request.flush({
      id: 7,
      nombre: 'Espresso',
      descripcion: '',
      precio: 1.4,
      disponible: true,
      activo: true,
      categoriaNombre: 'Café',
      alergenos: [],
    });
    expect((await product).id).toBe(7);
  });

  it('creates orders with the backend request shape', async () => {
    const orderRequest = api.createOrder([{ productoId: 7, cantidad: 2 }], 'CAFE10');
    const request = http.expectOne('/pedidos');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      lineas: [{ productoId: 7, cantidad: 2 }],
      codigoCupon: 'CAFE10',
    });
    request.flush({ id: 12, numeroTurno: 3, fecha: '', estado: 'pendiente', lineas: [] });
    expect(await orderRequest).toEqual({
      id: 12,
      numeroTurno: 3,
      fecha: '',
      estado: 'pendiente',
      lineas: [],
    });
  });

  it('sends valid backend states when updating an order', async () => {
    const updateRequest = api.changeOrderState(12, 'en_preparacion');
    const request = http.expectOne('/pedidos/12/estado');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ estado: 'en_preparacion' });
    request.flush({ id: 12, numeroTurno: 3, fecha: '', estado: 'en_preparacion', lineas: [] });
    expect((await updateRequest).estado).toBe('en_preparacion');
  });

  it('fetches a single order by its backend ID', async () => {
    const order = api.getOrder(12);
    const request = http.expectOne('/pedidos/12');
    expect(request.request.method).toBe('GET');
    request.flush({ id: 12, numeroTurno: 3, fecha: '', estado: 'pendiente', lineas: [] });
    expect((await order).id).toBe(12);
  });

  it('creates and validates coupons using backend endpoints', async () => {
    const coupon = api.createCoupon({
      codigo: 'CAFE10',
      tipo: 'porcentaje',
      valor: 10,
      fechaInicio: '2026-12-01T00:00:00',
      fechaFin: '2026-12-31T23:59:59',
      maxUsos: 20,
      importeMinimo: 5,
    });
    const createRequest = http.expectOne('/cupones');
    expect(createRequest.request.method).toBe('POST');
    createRequest.flush({ id: 2, codigo: 'CAFE10', tipo: 'porcentaje', valor: 10, activo: true });
    expect((await coupon).codigo).toBe('CAFE10');

    const validation = api.validateCoupon('CAFE10', 10, 'client@example.com');
    const validateRequest = http.expectOne('/cupones/validar');
    expect(validateRequest.request.method).toBe('POST');
    expect(validateRequest.request.body).toEqual({
      codigo: 'CAFE10',
      subtotal: 10,
      emailCliente: 'client@example.com',
    });
    validateRequest.flush({
      codigo: 'CAFE10',
      valido: true,
      descuentoAplicado: 1,
      totalConDescuento: 9,
      mensaje: 'Cupón aplicado',
    });
    expect((await validation).valido).toBe(true);
  });

  it('omits the optional customer email when it is unavailable', async () => {
    const validation = api.validateCoupon('CAFE10', 10);
    const request = http.expectOne('/cupones/validar');
    expect(request.request.body).toEqual({ codigo: 'CAFE10', subtotal: 10 });
    request.flush({
      codigo: 'CAFE10',
      valido: true,
      descuentoAplicado: 1,
      totalConDescuento: 9,
      mensaje: 'Cupón aplicado',
    });

    expect((await validation).valido).toBe(true);
  });

  it('loads daily sales and product ranking reports', async () => {
    const sales = api.dailySales('2026-12-03');
    const salesRequest = http.expectOne('/informes/ventas-dia?fecha=2026-12-03');
    expect(salesRequest.request.method).toBe('GET');
    salesRequest.flush({ numPedidos: 2, total: 10, base: 9.09, iva: 0.91 });
    expect((await sales).total).toBe(10);

    const ranking = api.productRanking('2026-12-01', '2026-12-03');
    const rankingRequest = http.expectOne(
      '/api/v1/informes/productos-top?desde=2026-12-01&hasta=2026-12-03&limite=5',
    );
    rankingRequest.flush([{ nombre: 'Espresso', totalVendido: 4 }]);
    expect((await ranking)[0].totalVendido).toBe(4);

    const limitedRanking = api.productRanking('2026-12-01', '2026-12-03', 3);
    const limitedRankingRequest = http.expectOne(
      '/api/v1/informes/productos-top?desde=2026-12-01&hasta=2026-12-03&limite=3',
    );
    limitedRankingRequest.flush([]);
    expect(await limitedRanking).toEqual([]);
  });

  it('tries the legacy product ranking routes only when the documented route is missing', async () => {
    const ranking = api.productRanking('2026-12-01', '2026-12-03');
    http.expectOne('/api/v1/informes/productos-top?desde=2026-12-01&hasta=2026-12-03&limite=5')
      .flush(null, { status: 404, statusText: 'Not Found' });
    await Promise.resolve();

    http.expectOne('/informes/productos-top?desde=2026-12-01&hasta=2026-12-03&limite=5')
      .flush(null, { status: 404, statusText: 'Not Found' });
    await Promise.resolve();

    http.expectOne('/informes/productos-ranking?desde=2026-12-01&hasta=2026-12-03&limite=5')
      .flush([{ nombre: 'Espresso', totalVendido: 4 }]);
    expect(await ranking).toEqual([{ nombre: 'Espresso', totalVendido: 4 }]);
  });

  it('updates, toggles, and deactivates products through their backend endpoints', async () => {
    const product = {
      nombre: 'Espresso',
      descripcion: 'Café corto',
      precio: 1.4,
      idCategoria: 2,
      idAlergenos: [1],
    };
    const update = api.updateProduct(7, product);
    const updateRequest = http.expectOne('/productos/7');
    expect(updateRequest.request.method).toBe('PUT');
    expect(updateRequest.request.body).toEqual({
      nombre: product.nombre,
      descripcion: product.descripcion,
      precio: product.precio,
      idCategoria: product.idCategoria,
      idsAlergenos: [1],
    });
    updateRequest.flush({
      id: 7,
      nombre: 'Espresso',
      descripcion: 'Café corto',
      precio: 1.4,
      disponible: true,
      activo: true,
      categoriaNombre: 'Café',
      alergenos: ['Leche'],
    });
    await update;

    const availability = api.changeProductAvailability(7, false);
    const availabilityRequest = http.expectOne('/productos/7/disponibilidad');
    expect(availabilityRequest.request.method).toBe('PATCH');
    expect(availabilityRequest.request.body).toEqual({ disponible: false });
    availabilityRequest.flush(null);
    await availability;

    const deactivate = api.deactivateProduct(7);
    const deactivateRequest = http.expectOne('/productos/7');
    expect(deactivateRequest.request.method).toBe('DELETE');
    deactivateRequest.flush(null);
    await deactivate;
  });
});
